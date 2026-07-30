import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { Paginated, paginate, PaginationDto } from '../../common/dto/pagination.dto';

const DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async stats() {
    const since30d = new Date(Date.now() - 30 * DAY);
    const [users, activeUsers, projects, tasks, completedTasks, aiGenerations, newUsers30d] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.user.count({ where: { lastSeenAt: { gte: since30d } } }),
        this.prisma.project.count(),
        this.prisma.task.count(),
        this.prisma.task.count({ where: { status: 'COMPLETED' } }),
        this.prisma.activityLog.count({ where: { action: 'AI_GENERATED' } }),
        this.prisma.user.count({ where: { createdAt: { gte: since30d } } }),
      ]);

    // Daily signups over the last 14 days for the growth chart.
    const since14d = new Date(Date.now() - 13 * DAY);
    since14d.setUTCHours(0, 0, 0, 0);
    const recentUsers = await this.prisma.user.findMany({
      where: { createdAt: { gte: since14d } },
      select: { createdAt: true },
    });
    const signups: Array<{ date: string; count: number }> = [];
    for (let i = 0; i < 14; i += 1) {
      const date = new Date(since14d.getTime() + i * DAY).toISOString().slice(0, 10);
      signups.push({
        date,
        count: recentUsers.filter((u) => u.createdAt.toISOString().slice(0, 10) === date).length,
      });
    }

    return {
      users,
      activeUsers,
      newUsers30d,
      projects,
      tasks,
      completedTasks,
      aiGenerations,
      signups,
    };
  }

  async listUsers(pagination: PaginationDto, search?: string): Promise<Paginated<unknown>> {
    const where: Prisma.UserWhereInput = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          avatarUrl: true,
          role: true,
          isActive: true,
          emailVerified: true,
          lastSeenAt: true,
          createdAt: true,
          _count: { select: { ownedProjects: true, memberships: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return paginate(items, total, pagination);
  }

  async updateUser(
    adminId: string,
    userId: string,
    data: { role?: UserRole; isActive?: boolean },
  ) {
    if (adminId === userId && (data.role === UserRole.USER || data.isActive === false)) {
      throw new BadRequestException('You cannot demote or deactivate your own account');
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });
  }

  async deleteUser(adminId: string, userId: string): Promise<void> {
    if (adminId === userId) throw new BadRequestException('You cannot delete your own account here');
    await this.prisma.user.delete({ where: { id: userId } });
  }

  async listProjects(pagination: PaginationDto, search?: string): Promise<Paginated<unknown>> {
    const where: Prisma.ProjectWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};
    const [items, total] = await this.prisma.$transaction([
      this.prisma.project.findMany({
        where,
        include: {
          owner: { select: { id: true, name: true, email: true } },
          _count: { select: { tasks: true, members: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      this.prisma.project.count({ where }),
    ]);
    return paginate(items, total, pagination);
  }

  async deleteProject(projectId: string): Promise<void> {
    await this.prisma.project.delete({ where: { id: projectId } });
  }

  async logs(pagination: PaginationDto): Promise<Paginated<unknown>> {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.activityLog.findMany({
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
          project: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      this.prisma.activityLog.count(),
    ]);
    return paginate(items, total, pagination);
  }
}
