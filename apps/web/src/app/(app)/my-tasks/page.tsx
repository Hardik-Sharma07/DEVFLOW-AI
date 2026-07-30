'use client';

import Link from 'next/link';
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { format, isPast } from 'date-fns';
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
import { PageHeader } from '@/components/shared/page-header';
import { PriorityBadge, StatusDot } from '@/components/shared/meta-badges';
import { tasksService } from '@/services/tasks.service';
import { useDebounce } from '@/hooks/use-debounce';
import { TASK_STATUSES } from '@/lib/constants';
import { cn } from '@/lib/utils';

const OPEN = 'OPEN';

export default function MyTasksPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(OPEN);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  const tasks = useQuery({
    queryKey: ['tasks', 'mine', { debouncedSearch, status, page }],
    queryFn: () =>
      tasksService.mine({
        search: debouncedSearch || undefined,
        status: status === OPEN ? undefined : status,
        page,
        limit: 20,
      }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="My Tasks" description="Everything assigned to you across projects" />

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search your tasks…"
            className="pl-8"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={OPEN}>Open tasks</SelectItem>
            {TASK_STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {tasks.isLoading ? (
        <div className="space-y-1.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      ) : tasks.data?.items.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="Nothing here"
          description="Tasks assigned to you will show up in this list."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border">
          {tasks.data?.items.map((task, index) => (
            <Link
              key={task.id}
              href={`/projects/${task.projectId}?task=${task.id}`}
              className={cn(
                'flex items-center gap-3 bg-card px-4 py-3 transition-colors hover:bg-accent',
                index > 0 && 'border-t',
              )}
            >
              <StatusDot status={task.status} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{task.title}</p>
                {task.project && (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: task.project.color }} />
                    {task.project.name}
                  </p>
                )}
              </div>
              {task.dueDate && (
                <span
                  className={cn(
                    'text-xs text-muted-foreground',
                    task.status !== 'COMPLETED' && isPast(new Date(task.dueDate)) && 'font-medium text-red-500',
                  )}
                >
                  {format(new Date(task.dueDate), 'MMM d')}
                </span>
              )}
              <PriorityBadge priority={task.priority} />
            </Link>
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
