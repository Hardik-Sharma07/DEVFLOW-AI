'use client';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { CommitActivity } from '@/types';

const LEVELS = [
  'bg-muted',
  'bg-emerald-900/60 dark:bg-emerald-900',
  'bg-emerald-700/70 dark:bg-emerald-700',
  'bg-emerald-500',
  'bg-emerald-400',
];

/** GitHub-style 52-week commit heatmap. */
export function ContributionGraph({ activity }: { activity: CommitActivity }) {
  if (activity.computing) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        GitHub is computing commit statistics — check back in a moment.
      </p>
    );
  }
  if (activity.weeks.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        No commit activity available for this repository.
      </p>
    );
  }

  const max = Math.max(1, ...activity.weeks.flatMap((week) => week.days));
  const levelFor = (count: number): string => {
    if (count === 0) return LEVELS[0];
    const ratio = count / max;
    if (ratio > 0.75) return LEVELS[4];
    if (ratio > 0.5) return LEVELS[3];
    if (ratio > 0.25) return LEVELS[2];
    return LEVELS[1];
  };

  const total = activity.weeks.reduce((sum, week) => sum + week.total, 0);

  return (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">
        {total.toLocaleString()} commits in the last year
      </p>
      <div className="flex gap-[3px] overflow-x-auto pb-2 scrollbar-thin">
        {activity.weeks.map((week) => (
          <div key={week.weekStart} className="flex flex-col gap-[3px]">
            {week.days.map((count, dayIndex) => (
              <Tooltip key={dayIndex}>
                <TooltipTrigger asChild>
                  <span className={`h-[10px] w-[10px] rounded-[2px] ${levelFor(count)}`} />
                </TooltipTrigger>
                <TooltipContent>
                  {count} commit{count === 1 ? '' : 's'} · week of {week.weekStart}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
        Less
        {LEVELS.map((level) => (
          <span key={level} className={`h-[10px] w-[10px] rounded-[2px] ${level}`} />
        ))}
        More
      </div>
    </div>
  );
}
