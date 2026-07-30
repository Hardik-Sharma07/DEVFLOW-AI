'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CheckSquare, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import { PriorityBadge, StatusDot } from '@/components/shared/meta-badges';
import { UserAvatar } from '@/components/shared/user-avatar';
import { tasksService } from '@/services/tasks.service';
import { useDebounce } from '@/hooks/use-debounce';
import { PRIORITIES, TASK_STATUSES, statusMeta } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { Project } from '@/types';

const ALL = 'ALL';
const ANYONE = 'ANYONE';

interface TaskListViewProps {
  project: Project;
  onTaskOpen: (taskId: string) => void;
}

/** Filterable, sortable, paginated flat list — the power-user view. */
export function TaskListView({ project, onTaskOpen }: TaskListViewProps) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(ALL);
  const [priority, setPriority] = useState(ALL);
  const [assigneeId, setAssigneeId] = useState(ANYONE);
  const [sort, setSort] = useState('position');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  const tasks = useQuery({
    queryKey: ['tasks', project.id, { debouncedSearch, status, priority, assigneeId, sort, page }],
    queryFn: () =>
      tasksService.list(project.id, {
        search: debouncedSearch || undefined,
        status: status === ALL ? undefined : status,
        priority: priority === ALL ? undefined : priority,
        assigneeId: assigneeId === ANYONE ? undefined : assigneeId,
        sort,
        page,
        limit: 20,
      }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search tasks…"
            className="pl-8"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {TASK_STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={priority} onValueChange={(value) => { setPriority(value); setPage(1); }}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All priorities</SelectItem>
            {PRIORITIES.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={assigneeId} onValueChange={(value) => { setAssigneeId(value); setPage(1); }}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANYONE}>Anyone</SelectItem>
            {project.members.map((member) => (
              <SelectItem key={member.userId} value={member.userId}>
                {member.user.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="position">Board order</SelectItem>
            <SelectItem value="createdAt">Newest</SelectItem>
            <SelectItem value="dueDate">Due date</SelectItem>
            <SelectItem value="priority">Priority</SelectItem>
            <SelectItem value="title">Title</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {tasks.isLoading ? (
        <div className="space-y-1.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      ) : tasks.data?.items.length === 0 ? (
        <EmptyState icon={CheckSquare} title="No tasks match" description="Adjust the filters or create a task on the board." />
      ) : (
        <div className="overflow-hidden rounded-xl border">
          {tasks.data?.items.map((task, index) => (
            <button
              key={task.id}
              onClick={() => onTaskOpen(task.id)}
              className={cn(
                'flex w-full items-center gap-3 bg-card px-4 py-2.5 text-left transition-colors hover:bg-accent',
                index > 0 && 'border-t',
              )}
            >
              <StatusDot status={task.status} />
              <span className="w-24 shrink-0 text-xs text-muted-foreground">
                {statusMeta(task.status).label}
              </span>
              <span
                className={cn(
                  'min-w-0 flex-1 truncate text-sm font-medium',
                  task.status === 'COMPLETED' && 'text-muted-foreground line-through',
                )}
              >
                {task.title}
              </span>
              {task.labels.slice(0, 2).map(({ label }) => (
                <span
                  key={label.id}
                  className="hidden rounded px-1.5 py-0.5 text-[10px] font-medium sm:inline"
                  style={{ color: label.color, backgroundColor: `${label.color}1f` }}
                >
                  {label.name}
                </span>
              ))}
              {task.dueDate && (
                <span className="hidden text-xs text-muted-foreground md:inline">
                  {format(new Date(task.dueDate), 'MMM d')}
                </span>
              )}
              <PriorityBadge priority={task.priority} />
              <UserAvatar user={task.assignee} className="h-6 w-6" />
            </button>
          ))}
        </div>
      )}

      {(tasks.data?.meta.pages ?? 1) > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {tasks.data?.meta.pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= (tasks.data?.meta.pages ?? 1)}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
