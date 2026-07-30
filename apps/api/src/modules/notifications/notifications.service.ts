import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { Paginated, paginate, PaginationDto } from '../../common/dto/pagination.dto';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  actorId?: string;
  data?: Prisma.InputJsonValue;
}

const NOTIFICATION_INCLUDE = {
  actor: { select: { id: true, name: true, avatarUrl: true } },
} satisfies Prisma.NotificationInclude;

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** Persists a notification and pushes it live to all of the user's devices. */
  async notify(input: CreateNotificationInput): Promise<void> {
    // Never notify users about their own actions.
    if (input.actorId && input.actorId === input.userId) return;
    const notification = await this.prisma.notification.create({
      data: input,
      include: NOTIFICATION_INCLUDE,
    });
    this.realtime.emitToUser(input.userId, 'notification:new', notification);
  }

  async notifyMany(userIds: string[], input: Omit<CreateNotificationInput, 'userId'>): Promise<void> {
    await Promise.all(userIds.map((userId) => this.notify({ ...input, userId })));
  }

  async list(
    userId: string,
    pagination: PaginationDto,
    unreadOnly: boolean,
  ): Promise<Paginated<unknown>> {
    const where: Prisma.NotificationWhereInput = { userId, ...(unreadOnly ? { read: false } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        include: NOTIFICATION_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return paginate(items, total, pagination);
  }

  async unreadCount(userId: string): Promise<{ count: number }> {
    const count = await this.prisma.notification.count({ where: { userId, read: false } });
    return { count };
  }

  async markRead(userId: string, id: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { read: true },
    });
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.notification.deleteMany({ where: { id, userId } });
  }

  /**
   * Daily deadline sweep: notifies assignees about tasks due within 24 hours.
   * Runs at 08:00 UTC so it lands in most working mornings.
   */
  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async notifyUpcomingDeadlines(): Promise<void> {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tasks = await this.prisma.task.findMany({
      where: {
        dueDate: { gte: now, lte: tomorrow },
        status: { not: 'COMPLETED' },
        assigneeId: { not: null },
      },
      include: { project: { select: { id: true, name: true } } },
    });
    await Promise.all(
      tasks.map((task) =>
        this.notify({
          userId: task.assigneeId as string,
          type: NotificationType.DEADLINE_SOON,
          title: `"${task.title}" is due tomorrow`,
          body: `In project ${task.project.name}`,
          data: { taskId: task.id, projectId: task.project.id },
        }),
      ),
    );
  }
}
