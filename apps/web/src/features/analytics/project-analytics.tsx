'use client';

import { useQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { UserAvatar } from '@/components/shared/user-avatar';
import { ActivityChart, BurndownChart, VelocityChart } from './charts';
import { analyticsService } from '@/services/misc.service';

/** Full analytics suite, reused by the global page (no projectId) and project tab. */
export function ProjectAnalytics({ projectId }: { projectId?: string }) {
  const analytics = useQuery({
    queryKey: ['analytics', 'overview', projectId ?? 'global'],
    queryFn: () => analyticsService.overview(projectId),
  });

  if (analytics.isLoading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-72 rounded-xl" />
        ))}
      </div>
    );
  }

  const data = analytics.data;
  if (!data) return null;

  return (
    <div className="space-y-4">
      {/* Totals strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Completed', value: data.totals.completed },
          { label: 'Pending', value: data.totals.pending },
          { label: 'In progress', value: data.totals.inProgress },
          { label: 'In review', value: data.totals.inReview },
          { label: 'Overdue', value: data.totals.overdue },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <p className="text-xl font-semibold">{stat.value}</p>
              <p className="text-xs text-muted-foreground">{stat.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Monthly activity</CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityChart data={data.monthlyActivity} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Burn-down — last 30 days</CardTitle>
          </CardHeader>
          <CardContent>
            <BurndownChart data={data.burndown} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Velocity — completed per week</CardTitle>
          </CardHeader>
          <CardContent>
            <VelocityChart data={data.velocity} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Team productivity — last 30 days</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.teamProductivity.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No completed assigned tasks yet.
              </p>
            ) : (
              data.teamProductivity.map((entry) => {
                const max = data.teamProductivity[0]?.completed ?? 1;
                return (
                  <div key={entry.user.id} className="flex items-center gap-3">
                    <UserAvatar user={entry.user} className="h-7 w-7" />
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between text-sm">
                        <span className="truncate font-medium">{entry.user.name}</span>
                        <span className="text-muted-foreground">{entry.completed}</span>
                      </div>
                      <Progress value={(entry.completed / max) * 100} className="mt-1 h-1.5" />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Project completion */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Project completion</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.projectCompletion.map((project) => (
              <div key={project.id}>
                <div className="flex justify-between text-sm">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: project.color }} />
                    {project.name}
                  </span>
                  <span className="text-muted-foreground">
                    {project.completed}/{project.total} · {project.percent}%
                  </span>
                </div>
                <Progress value={project.percent} className="mt-1 h-1.5" />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Insights */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Sparkles className="h-4 w-4 text-primary" /> AI insights
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.insights.map((insight) => (
              <p key={insight} className="border-l-2 border-primary/50 pl-3 text-sm text-muted-foreground">
                {insight}
              </p>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
