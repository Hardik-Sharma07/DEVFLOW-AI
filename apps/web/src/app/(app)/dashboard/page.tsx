'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleDashed,
  Clock,
  FolderKanban,
  Plus,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { PriorityBadge, StatusDot } from '@/components/shared/meta-badges';
import { ActivityChart } from '@/features/analytics/charts';
import { analyticsService } from '@/services/misc.service';
import { tasksService } from '@/services/tasks.service';
import { projectsService } from '@/services/projects.service';
import { useAuthStore } from '@/store/auth-store';

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);

  const analytics = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => analyticsService.overview(),
  });
  const myTasks = useQuery({
    queryKey: ['tasks', 'mine', 'dashboard'],
    queryFn: () => tasksService.mine({ limit: 6 }),
  });
  const recentProjects = useQuery({
    queryKey: ['projects', 'recent'],
    queryFn: () => projectsService.list({ limit: 4, sort: 'updatedAt' }),
  });

  const totals = analytics.data?.totals;
  const statCards = [
    { label: 'Completed', value: totals?.completed, icon: CheckCircle2, color: 'text-emerald-500' },
    { label: 'Pending', value: totals?.pending, icon: CircleDashed, color: 'text-blue-400' },
    { label: 'In progress', value: totals?.inProgress, icon: Clock, color: 'text-amber-500' },
    { label: 'Overdue', value: totals?.overdue, icon: AlertTriangle, color: 'text-red-500' },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title={`${greeting()}, ${user?.name?.split(' ')[0] ?? 'there'}`}
        description={format(new Date(), 'EEEE, MMMM d')}
        actions={
          <Button asChild>
            <Link href="/projects?new=1">
              <Plus className="h-4 w-4" /> New project
            </Link>
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {statCards.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-center gap-3 p-4">
              <stat.icon className={`h-5 w-5 ${stat.color}`} />
              <div>
                {analytics.isLoading ? (
                  <Skeleton className="h-6 w-10" />
                ) : (
                  <p className="text-xl font-semibold leading-none">{stat.value ?? 0}</p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">{stat.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Weekly activity */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Activity — last 7 days</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.isLoading ? (
              <Skeleton className="h-[220px] w-full" />
            ) : (
              <ActivityChart data={analytics.data?.weeklyActivity ?? []} />
            )}
          </CardContent>
        </Card>

        {/* AI insights */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Sparkles className="h-4 w-4 text-primary" /> Insights
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {analytics.isLoading ? (
              <>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-4/6" />
              </>
            ) : (
              (analytics.data?.insights ?? []).map((insight) => (
                <p key={insight} className="border-l-2 border-primary/50 pl-3 text-sm text-muted-foreground">
                  {insight}
                </p>
              ))
            )}
            <Button variant="outline" size="sm" className="w-full" asChild>
              <Link href="/ai">
                Ask the AI assistant <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* My tasks */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm">My tasks</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/my-tasks">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {myTasks.isLoading ? (
              Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)
            ) : myTasks.data?.items.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nothing assigned to you. Enjoy the calm 🌴
              </p>
            ) : (
              myTasks.data?.items.map((task) => (
                <Link
                  key={task.id}
                  href={`/projects/${task.projectId}?task=${task.id}`}
                  className="flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent"
                >
                  <StatusDot status={task.status} />
                  <span className="min-w-0 flex-1 truncate text-sm">{task.title}</span>
                  {task.dueDate && (
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(task.dueDate), 'MMM d')}
                    </span>
                  )}
                  <PriorityBadge priority={task.priority} />
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* Recent projects */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm">Recent projects</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/projects">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {recentProjects.isLoading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)
            ) : recentProjects.data?.items.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title="No projects yet"
                description="Create your first project to get moving."
                action={
                  <Button size="sm" asChild>
                    <Link href="/projects?new=1">
                      <Plus className="h-3.5 w-3.5" /> New project
                    </Link>
                  </Button>
                }
                className="border-0 py-6"
              />
            ) : (
              recentProjects.data?.items.map((project) => {
                const percent =
                  project._count.tasks === 0
                    ? 0
                    : Math.round(((project.completedTasks ?? 0) / project._count.tasks) * 100);
                return (
                  <Link
                    key={project.id}
                    href={`/projects/${project.id}`}
                    className="flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent"
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold"
                      style={{ backgroundColor: `${project.color}22`, color: project.color }}
                    >
                      {project.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{project.name}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <Progress value={percent} className="h-1 flex-1" />
                        <span className="text-[11px] text-muted-foreground">{percent}%</span>
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return 'Burning the midnight oil';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
