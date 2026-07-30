import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const RESULTS_PER_TYPE = 5;

/**
 * Global search across everything the user can access. Uses Postgres
 * case-insensitive matching; membership scoping keeps results private.
 */
@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(userId: string, query: string) {
    const q = query.trim();
    if (q.length < 2) return { projects: [], tasks: [], comments: [], users: [] };

    const memberOf = { members: { some: { userId } } };

    const [projects, tasks, comments, users] = await Promise.all([
      this.prisma.project.findMany({
        where: {
          ...memberOf,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { id: true, name: true, slug: true, icon: true, color: true, isArchived: true },
        take: RESULTS_PER_TYPE,
      }),
      this.prisma.task.findMany({
        where: {
          project: memberOf,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          project: { select: { id: true, name: true, color: true } },
        },
        take: RESULTS_PER_TYPE * 2,
      }),
      this.prisma.comment.findMany({
        where: {
          task: { project: memberOf },
          body: { contains: q, mode: 'insensitive' },
        },
        select: {
          id: true,
          body: true,
          createdAt: true,
          author: { select: { id: true, name: true, avatarUrl: true } },
          task: { select: { id: true, title: true, projectId: true } },
        },
        take: RESULTS_PER_TYPE,
      }),
      // People search is scoped to users who share at least one project.
      this.prisma.user.findMany({
        where: {
          memberships: { some: { project: memberOf } },
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            { username: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { id: true, name: true, email: true, avatarUrl: true, username: true },
        take: RESULTS_PER_TYPE,
      }),
    ]);

    return {
      projects,
      tasks,
      comments: comments.map((c) => ({ ...c, body: c.body.slice(0, 160) })),
      users,
    };
  }
}
