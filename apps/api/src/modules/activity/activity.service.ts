import { Injectable, Logger } from '@nestjs/common';
import { ActivityAction, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { Paginated, paginate, PaginationDto } from '../../common/dto/pagination.dto';

export interface LogActivityInput {
  userId: string;
  action: ActivityAction;
  projectId?: string;
  taskId?: string;
  data?: Prisma.InputJsonValue;
}

const ACTIVITY_INCLUDE = {
  user: { select: { id: true, name: true, avatarUrl: true } },
  project: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.ActivityLogInclude;

/**
 * Append-only activity stream. Writes are fire-and-forget so a logging
 * failure can never break the primary operation.
 */
@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(private readonly prisma: PrismaService) {}

  log(input: LogActivityInput): void {
    void this.prisma.activityLog
      .create({
        data: {
          userId: input.userId,
          action: input.action,
          projectId: input.projectId,
          taskId: input.taskId,
          data: input.data,
        },
      })
      .catch((err) => this.logger.warn(`Failed to log activity: ${(err as Error).message}`));
  }

  async forProject(projectId: string, pagination: PaginationDto): Promise<Paginated<unknown>> {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.activityLog.findMany({
        where: { projectId },
        include: ACTIVITY_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      this.prisma.activityLog.count({ where: { projectId } }),
    ]);
    return paginate(items, total, pagination);
  }

  async forUser(userId: string, pagination: PaginationDto): Promise<Paginated<unknown>> {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.activityLog.findMany({
        where: { userId },
        include: ACTIVITY_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      this.prisma.activityLog.count({ where: { userId } }),
    ]);
    return paginate(items, total, pagination);
  }

  async forTask(taskId: string): Promise<unknown[]> {
    return this.prisma.activityLog.findMany({
      where: { taskId },
      include: ACTIVITY_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
