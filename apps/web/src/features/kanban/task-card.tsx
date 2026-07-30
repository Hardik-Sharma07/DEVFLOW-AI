'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { format } from 'date-fns';
import { CalendarDays, CheckSquare, MessageSquare, Paperclip } from 'lucide-react';
import { UserAvatar } from '@/components/shared/user-avatar';
import { PriorityBadge } from '@/components/shared/meta-badges';
import { cn } from '@/lib/utils';
import type { Task } from '@/types';

interface TaskCardProps {
  task: Task;
  onClick?: () => void;
  /** True for the floating DragOverlay copy. */
  overlay?: boolean;
}

export function TaskCard({ task, onClick, overlay }: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', task },
  });

  const isOverdue =
    task.dueDate && task.status !== 'COMPLETED' && new Date(task.dueDate) < new Date();
  const doneSubtasks = task.subtasks?.filter((s) => s.status === 'COMPLETED').length ?? 0;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className={cn(
        'group cursor-pointer select-none rounded-lg border bg-card p-3 shadow-sm transition-shadow hover:border-primary/40 hover:shadow-md',
        isDragging && 'opacity-40',
        overlay && 'rotate-2 border-primary/50 shadow-xl ring-1 ring-primary/30',
      )}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-sm font-medium leading-snug">{task.title}</p>
        {task.assignee && <UserAvatar user={task.assignee} className="h-5 w-5 shrink-0" />}
      </div>

      {task.labels.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {task.labels.slice(0, 3).map(({ label }) => (
            <span
              key={label.id}
              className="rounded px-1.5 py-0.5 text-[10px] font-medium"
              style={{ color: label.color, backgroundColor: `${label.color}1f` }}
            >
              {label.name}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground">
        <PriorityBadge priority={task.priority} />
        {task.dueDate && (
          <span className={cn('flex items-center gap-1', isOverdue && 'font-medium text-red-500')}>
            <CalendarDays className="h-3 w-3" />
            {format(new Date(task.dueDate), 'MMM d')}
          </span>
        )}
        {task._count.subtasks > 0 && (
          <span className="flex items-center gap-1">
            <CheckSquare className="h-3 w-3" />
            {doneSubtasks}/{task._count.subtasks}
          </span>
        )}
        {task._count.comments > 0 && (
          <span className="flex items-center gap-1">
            <MessageSquare className="h-3 w-3" />
            {task._count.comments}
          </span>
        )}
        {task._count.attachments > 0 && (
          <span className="flex items-center gap-1">
            <Paperclip className="h-3 w-3" />
            {task._count.attachments}
          </span>
        )}
      </div>
    </div>
  );
}
