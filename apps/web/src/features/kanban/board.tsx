'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useDroppable } from '@dnd-kit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { TaskCard } from './task-card';
import { tasksService } from '@/services/tasks.service';
import { apiErrorMessage } from '@/lib/api';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { TASK_STATUSES } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import type { BoardColumns, Task, TaskStatus } from '@/types';

const EMPTY_BOARD: BoardColumns = { TODO: [], IN_PROGRESS: [], REVIEW: [], COMPLETED: [] };

interface KanbanBoardProps {
  projectId: string;
  onTaskOpen: (taskId: string) => void;
  canEdit: boolean;
}

/**
 * Linear-style board: fully optimistic — cards move instantly on drag, the
 * PATCH happens in the background, and websocket events keep everyone else
 * in sync (our own events are ignored via actorId).
 */
export function KanbanBoard({ projectId, onTaskOpen, canEdit }: KanbanBoardProps) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const [columns, setColumns] = useState<BoardColumns>(EMPTY_BOARD);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const draggingRef = useRef(false);

  const board = useQuery({
    queryKey: ['board', projectId],
    queryFn: () => tasksService.board(projectId),
  });

  // Mirror server data into local state (except mid-drag).
  useEffect(() => {
    if (board.data && !draggingRef.current) setColumns(board.data);
  }, [board.data]);

  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ['board', projectId] }),
    [queryClient, projectId],
  );

  useSocketEvent<Task>('task:created', (task) => {
    if (task.projectId === projectId) refresh();
  });
  useSocketEvent<Task>('task:updated', (task) => {
    if (task.projectId === projectId) refresh();
  });
  useSocketEvent<{ task: Task; actorId: string }>('task:moved', ({ task, actorId }) => {
    if (task.projectId === projectId && actorId !== userId) refresh();
  });
  useSocketEvent<{ projectId: string }>('task:deleted', (payload) => {
    if (payload.projectId === projectId) refresh();
  });

  const move = useMutation({
    mutationFn: ({
      taskId,
      status,
      afterId,
      beforeId,
    }: {
      taskId: string;
      status: TaskStatus;
      afterId?: string;
      beforeId?: string;
    }) => tasksService.move(taskId, status, afterId, beforeId),
    onError: (error) => {
      toast.error(apiErrorMessage(error));
      refresh();
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const findColumn = (taskId: string): TaskStatus | undefined => {
    for (const status of Object.keys(columns) as TaskStatus[]) {
      if (columns[status].some((task) => task.id === taskId)) return status;
    }
    return undefined;
  };

  const resolveTarget = (overId: string): TaskStatus | undefined => {
    if (overId.startsWith('column-')) return overId.replace('column-', '') as TaskStatus;
    return findColumn(overId);
  };

  const onDragStart = (event: DragStartEvent) => {
    draggingRef.current = true;
    const task = event.active.data.current?.task as Task | undefined;
    setActiveTask(task ?? null);
  };

  const onDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const sourceColumn = findColumn(activeId);
    const targetColumn = resolveTarget(String(over.id));
    if (!sourceColumn || !targetColumn || sourceColumn === targetColumn) return;

    // Move the card across columns in local state while hovering.
    setColumns((current) => {
      const task = current[sourceColumn].find((t) => t.id === activeId);
      if (!task) return current;
      const overIndex = current[targetColumn].findIndex((t) => t.id === String(over.id));
      const insertAt = overIndex >= 0 ? overIndex : current[targetColumn].length;
      const next = { ...current };
      next[sourceColumn] = current[sourceColumn].filter((t) => t.id !== activeId);
      next[targetColumn] = [
        ...current[targetColumn].slice(0, insertAt),
        { ...task, status: targetColumn },
        ...current[targetColumn].slice(insertAt),
      ];
      return next;
    });
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);
    draggingRef.current = false;
    if (!over) return;

    const activeId = String(active.id);
    const targetColumn = resolveTarget(String(over.id)) ?? findColumn(activeId);
    if (!targetColumn) return;

    setColumns((current) => {
      const column = [...current[targetColumn]];
      const fromIndex = column.findIndex((t) => t.id === activeId);
      if (fromIndex === -1) return current;

      let toIndex = column.findIndex((t) => t.id === String(over.id));
      if (toIndex === -1) toIndex = column.length - 1;

      const [task] = column.splice(fromIndex, 1);
      column.splice(toIndex, 0, task);

      const afterId = toIndex > 0 ? column[toIndex - 1].id : undefined;
      const beforeId = toIndex < column.length - 1 ? column[toIndex + 1].id : undefined;
      move.mutate({ taskId: activeId, status: targetColumn, afterId, beforeId });

      return { ...current, [targetColumn]: column };
    });
  };

  if (board.isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {TASK_STATUSES.map((status) => (
          <div key={status.value} className="space-y-3 rounded-xl bg-muted/40 p-3">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
    >
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {TASK_STATUSES.map((status) => (
          <BoardColumn
            key={status.value}
            status={status.value}
            label={status.label}
            color={status.color}
            tasks={columns[status.value]}
            projectId={projectId}
            onTaskOpen={onTaskOpen}
            canEdit={canEdit}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
        {activeTask ? <TaskCard task={activeTask} overlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}

interface BoardColumnProps {
  status: TaskStatus;
  label: string;
  color: string;
  tasks: Task[];
  projectId: string;
  onTaskOpen: (taskId: string) => void;
  canEdit: boolean;
}

function BoardColumn({ status, label, color, tasks, projectId, onTaskOpen, canEdit }: BoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `column-${status}` });
  const [adding, setAdding] = useState(false);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex max-h-[calc(100vh-16rem)] flex-col rounded-xl bg-muted/40 transition-colors',
        isOver && 'bg-primary/5 ring-1 ring-primary/30',
      )}
    >
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2 text-sm font-medium">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
          {label}
          <span className="text-xs text-muted-foreground">{tasks.length}</span>
        </div>
        {canEdit && (
          <Button variant="ghost" size="icon-sm" aria-label={`Add task to ${label}`} onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-2 pb-2 scrollbar-thin">
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          <AnimatePresence initial={false}>
            {tasks.map((task) => (
              <motion.div
                key={task.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.15 }}
              >
                <TaskCard task={task} onClick={() => onTaskOpen(task.id)} />
              </motion.div>
            ))}
          </AnimatePresence>
        </SortableContext>
        {adding && <QuickAddTask projectId={projectId} status={status} onClose={() => setAdding(false)} />}
        {tasks.length === 0 && !adding && (
          <div className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
            Drop tasks here
          </div>
        )}
      </div>
    </div>
  );
}

function QuickAddTask({
  projectId,
  status,
  onClose,
}: {
  projectId: string;
  status: TaskStatus;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');

  const create = useMutation({
    mutationFn: () => tasksService.create(projectId, { title: title.trim(), status }),
    onSuccess: () => {
      setTitle('');
      queryClient.invalidateQueries({ queryKey: ['board', projectId] });
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const submit = () => {
    if (title.trim()) create.mutate();
    else onClose();
  };

  return (
    <div className="rounded-lg border bg-card p-2 shadow-sm">
      <Textarea
        autoFocus
        rows={2}
        placeholder="Task title… (Enter to add)"
        className="min-h-0 resize-none border-0 p-1 text-sm shadow-none focus-visible:ring-0"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
          if (event.key === 'Escape') onClose();
        }}
      />
      <div className="flex items-center justify-end gap-1 pt-1">
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Cancel">
          <X className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" className="h-7" onClick={submit} disabled={create.isPending || !title.trim()}>
          Add
        </Button>
      </div>
    </div>
  );
}
