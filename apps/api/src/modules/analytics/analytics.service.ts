import { Injectable } from '@nestjs/common';
import { Prisma, TaskStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ProjectsService } from '../projects/projects.service';

const DAY = 24 * 60 * 60 * 1000;

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Analytics are computed on read and cached for 60s in Redis. At 100k users
 * the hot aggregates would move to materialized views or a warehouse; the
 * REST contract here would not change.
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly projects: ProjectsService,
  ) {}

  async overview(userId: string, projectId?: string) {
    if (projectId) await this.projects.assertRole(projectId, userId);
    const cacheKey = `analytics:${projectId ?? `user:${userId}`}`;
    const cached = await this.redis.get<unknown>(cacheKey);
    if (cached) return cached;

    const taskScope: Prisma.TaskWhereInput = projectId
      ? { projectId, parentId: null }
      : { project: { members: { some: { userId } }, isArchived: false }, parentId: null };

    const now = new Date();
    const [completed, pending, overdue, inProgress, inReview] = await Promise.all([
      this.prisma.task.count({ where: { ...taskScope, status: TaskStatus.COMPLETED } }),
      this.prisma.task.count({ where: { ...taskScope, status: { not: TaskStatus.COMPLETED } } }),
      this.prisma.task.count({
        where: { ...taskScope, status: { not: TaskStatus.COMPLETED }, dueDate: { lt: now } },
      }),
      this.prisma.task.count({ where: { ...taskScope, status: TaskStatus.IN_PROGRESS } }),
      this.prisma.task.count({ where: { ...taskScope, status: TaskStatus.REVIEW } }),
    ]);

    const [weeklyActivity, monthlyActivity, burndown, velocity, teamProductivity, projectCompletion] =
      await Promise.all([
        this.activitySeries(taskScope, 7),
        this.activitySeries(taskScope, 30),
        this.burndown(taskScope, 30),
        this.velocity(taskScope, 8),
        this.teamProductivity(userId, projectId),
        this.projectCompletion(userId, projectId),
      ]);

    const result = {
      totals: { completed, pending, overdue, inProgress, inReview },
      weeklyActivity,
      monthlyActivity,
      burndown,
      velocity,
      teamProductivity,
      projectCompletion,
      insights: this.insights({ completed, pending, overdue, velocity, teamProductivity }),
    };
    await this.redis.set(cacheKey, result, 60);
    return result;
  }

  /** Tasks created & completed per day for the last `days` days. */
  private async activitySeries(scope: Prisma.TaskWhereInput, days: number) {
    const since = new Date(Date.now() - (days - 1) * DAY);
    since.setUTCHours(0, 0, 0, 0);

    const [created, done] = await Promise.all([
      this.prisma.task.findMany({
        where: { ...scope, createdAt: { gte: since } },
        select: { createdAt: true },
      }),
      this.prisma.task.findMany({
        where: { ...scope, completedAt: { gte: since } },
        select: { completedAt: true },
      }),
    ]);

    const series: Array<{ date: string; created: number; completed: number }> = [];
    for (let i = 0; i < days; i += 1) {
      const date = dayKey(new Date(since.getTime() + i * DAY));
      series.push({ date, created: 0, completed: 0 });
    }
    const index = new Map(series.map((entry, i) => [entry.date, i]));
    for (const task of created) {
      const i = index.get(dayKey(task.createdAt));
      if (i !== undefined) series[i].created += 1;
    }
    for (const task of done) {
      const i = index.get(dayKey(task.completedAt as Date));
      if (i !== undefined) series[i].completed += 1;
    }
    return series;
  }

  /** Open (remaining) task count per day — classic burn-down input. */
  private async burndown(scope: Prisma.TaskWhereInput, days: number) {
    const tasks = await this.prisma.task.findMany({
      where: scope,
      select: { createdAt: true, completedAt: true },
    });
    const series: Array<{ date: string; remaining: number }> = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const endOfDay = new Date(Date.now() - i * DAY);
      endOfDay.setUTCHours(23, 59, 59, 999);
      const remaining = tasks.filter(
        (t) => t.createdAt <= endOfDay && (!t.completedAt || t.completedAt > endOfDay),
      ).length;
      series.push({ date: dayKey(endOfDay), remaining });
    }
    return series;
  }

  /** Completed tasks per ISO week for the last `weeks` weeks. */
  private async velocity(scope: Prisma.TaskWhereInput, weeks: number) {
    const since = new Date(Date.now() - weeks * 7 * DAY);
    const done = await this.prisma.task.findMany({
      where: { ...scope, completedAt: { gte: since } },
      select: { completedAt: true },
    });
    const series: Array<{ week: string; completed: number }> = [];
    for (let i = weeks - 1; i >= 0; i -= 1) {
      const weekStart = new Date(Date.now() - i * 7 * DAY);
      const weekEnd = new Date(weekStart.getTime() + 7 * DAY);
      series.push({
        week: dayKey(weekStart),
        completed: done.filter(
          (t) => (t.completedAt as Date) >= weekStart && (t.completedAt as Date) < weekEnd,
        ).length,
      });
    }
    return series;
  }

  private async teamProductivity(userId: string, projectId?: string) {
    const since = new Date(Date.now() - 30 * DAY);
    const where: Prisma.TaskWhereInput = projectId
      ? { projectId, completedAt: { gte: since }, assigneeId: { not: null } }
      : {
          project: { members: { some: { userId } }, isArchived: false },
          completedAt: { gte: since },
          assigneeId: { not: null },
        };
    const grouped = await this.prisma.task.groupBy({
      by: ['assigneeId'],
      where,
      _count: { _all: true },
      orderBy: { _count: { assigneeId: 'desc' } },
      take: 10,
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: grouped.map((g) => g.assigneeId as string) } },
      select: { id: true, name: true, avatarUrl: true },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return grouped.map((g) => ({
      user: byId.get(g.assigneeId as string) ?? { id: g.assigneeId, name: 'Unknown', avatarUrl: null },
      completed: g._count._all,
    }));
  }

  private async projectCompletion(userId: string, projectId?: string) {
    const projects = await this.prisma.project.findMany({
      where: projectId ? { id: projectId } : { members: { some: { userId } }, isArchived: false },
      select: { id: true, name: true, color: true },
      take: 12,
      orderBy: { updatedAt: 'desc' },
    });
    return Promise.all(
      projects.map(async (project) => {
        const [total, done] = await Promise.all([
          this.prisma.task.count({ where: { projectId: project.id, parentId: null } }),
          this.prisma.task.count({
            where: { projectId: project.id, parentId: null, status: TaskStatus.COMPLETED },
          }),
        ]);
        return {
          ...project,
          total,
          completed: done,
          percent: total === 0 ? 0 : Math.round((done / total) * 100),
        };
      }),
    );
  }

  /** Deterministic, data-grounded insights (deep analysis lives in the AI module). */
  private insights(data: {
    completed: number;
    pending: number;
    overdue: number;
    velocity: Array<{ completed: number }>;
    teamProductivity: Array<{ user: { name: string } | null; completed: number }>;
  }): string[] {
    const insights: string[] = [];
    const recentVelocity = data.velocity.slice(-2).reduce((sum, w) => sum + w.completed, 0);
    const previousVelocity = data.velocity.slice(-4, -2).reduce((sum, w) => sum + w.completed, 0);

    if (data.overdue > 0) {
      insights.push(
        `${data.overdue} task${data.overdue === 1 ? ' is' : 's are'} overdue — consider re-prioritizing or moving deadlines.`,
      );
    }
    if (previousVelocity > 0 && recentVelocity > previousVelocity) {
      insights.push(
        `Velocity is up ${Math.round(((recentVelocity - previousVelocity) / previousVelocity) * 100)}% versus the previous two weeks. Momentum is strong.`,
      );
    } else if (previousVelocity > 0 && recentVelocity < previousVelocity) {
      insights.push(
        `Velocity dropped ${Math.round(((previousVelocity - recentVelocity) / previousVelocity) * 100)}% versus the previous two weeks — check for blockers.`,
      );
    }
    if (data.teamProductivity[0]?.completed) {
      insights.push(
        `${data.teamProductivity[0].user?.name ?? 'A teammate'} leads the team with ${data.teamProductivity[0].completed} tasks completed in 30 days.`,
      );
    }
    if (data.pending > 0 && data.completed / Math.max(1, data.completed + data.pending) >= 0.75) {
      insights.push('Over 75% of all work is complete — the finish line is close.');
    }
    if (insights.length === 0) {
      insights.push('Everything looks healthy. Create tasks and start shipping to unlock richer insights.');
    }
    return insights;
  }
}
