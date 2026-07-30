import { AlertTriangle, ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { priorityMeta, projectStatusMeta, statusMeta } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { Priority, ProjectStatus, TaskStatus } from '@/types';

const PRIORITY_ICONS = {
  LOW: ArrowDown,
  MEDIUM: Minus,
  HIGH: ArrowUp,
  URGENT: AlertTriangle,
} as const;

export function PriorityBadge({ priority, className }: { priority: Priority; className?: string }) {
  const meta = priorityMeta(priority);
  const Icon = PRIORITY_ICONS[priority];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium',
        className,
      )}
      style={{ color: meta.color, backgroundColor: `${meta.color}1f` }}
    >
      <Icon className="h-3 w-3" />
      {meta.label}
    </span>
  );
}

export function StatusDot({ status, className }: { status: TaskStatus; className?: string }) {
  const meta = statusMeta(status);
  return (
    <span
      className={cn('inline-block h-2 w-2 shrink-0 rounded-full', className)}
      style={{ backgroundColor: meta.color }}
      title={meta.label}
    />
  );
}

export function ProjectStatusBadge({
  status,
  className,
}: {
  status: ProjectStatus;
  className?: string;
}) {
  const meta = projectStatusMeta(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium',
        className,
      )}
      style={{ color: meta.color, backgroundColor: `${meta.color}1f` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.label}
    </span>
  );
}
