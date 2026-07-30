import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Builds a compact, token-budget-conscious textual snapshot of a project for
 * grounding AI prompts: metadata, members, task table, recent activity and
 * simple velocity stats.
 */
@Injectable()
export class AiContextBuilder {
  constructor(private readonly prisma: PrismaService) {}

  async build(projectId: string): Promise<string> {
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      include: {
        members: { include: { user: { select: { id: true, name: true } } } },
        tasks: {
          where: { parentId: null },
          include: {
            assignee: { select: { name: true } },
            labels: { include: { label: { select: { name: true } } } },
          },
          orderBy: [{ status: 'asc' }, { position: 'asc' }],
          take: 120,
        },
        sprints: { orderBy: { startDate: 'desc' }, take: 3 },
      },
    });

    const now = new Date();
    const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const [completedRecently, recentActivity] = await Promise.all([
      this.prisma.task.count({
        where: { projectId, status: 'COMPLETED', completedAt: { gte: twoWeeksAgo } },
      }),
      this.prisma.activityLog.findMany({
        where: { projectId },
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    const lines: string[] = [];
    lines.push(`# Project context (as of ${now.toISOString().slice(0, 10)})`);
    lines.push(`Name: ${project.name}`);
    if (project.description) lines.push(`Description: ${project.description}`);
    lines.push(`Status: ${project.status} | Priority: ${project.priority}`);
    if (project.dueDate) lines.push(`Deadline: ${project.dueDate.toISOString().slice(0, 10)}`);
    if (project.tags.length) lines.push(`Tags: ${project.tags.join(', ')}`);
    lines.push(
      `Team (${project.members.length}): ${project.members
        .map((m) => `${m.user.name} (${m.role.toLowerCase()}, id=${m.userId})`)
        .join(', ')}`,
    );
    lines.push(`Velocity: ${completedRecently} tasks completed in the last 14 days.`);

    if (project.sprints.length) {
      lines.push('\n## Sprints');
      for (const sprint of project.sprints) {
        lines.push(
          `- ${sprint.name} (${sprint.startDate.toISOString().slice(0, 10)} → ${sprint.endDate.toISOString().slice(0, 10)})${sprint.goal ? `: ${sprint.goal}` : ''}`,
        );
      }
    }

    lines.push(`\n## Tasks (${project.tasks.length} shown)`);
    lines.push('| id | title | status | priority | assignee | due | labels |');
    lines.push('|---|---|---|---|---|---|---|');
    for (const task of project.tasks) {
      lines.push(
        `| ${task.id} | ${task.title.replace(/\|/g, '/')} | ${task.status} | ${task.priority} | ${task.assignee?.name ?? '-'} | ${task.dueDate?.toISOString().slice(0, 10) ?? '-'} | ${task.labels.map((l) => l.label.name).join(' ') || '-'} |`,
      );
    }

    if (recentActivity.length) {
      lines.push('\n## Recent activity');
      for (const event of recentActivity) {
        lines.push(
          `- ${event.createdAt.toISOString().slice(0, 16)} ${event.user.name}: ${event.action}${this.describe(event.data)}`,
        );
      }
    }

    return lines.join('\n');
  }

  private describe(data: unknown): string {
    if (!data || typeof data !== 'object') return '';
    const record = data as Record<string, unknown>;
    const title = record.title ?? record.taskTitle ?? record.name ?? record.fileName;
    return title ? ` — ${String(title)}` : '';
  }
}
