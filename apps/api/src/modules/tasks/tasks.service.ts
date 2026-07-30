import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ActivityAction,
  NotificationType,
  Prisma,
  ProjectRole,
  TaskStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { ProjectsService } from '../projects/projects.service';
import { Paginated, paginate } from '../../common/dto/pagination.dto';
import { CreateTaskDto, MoveTaskDto, QueryTasksDto, UpdateTaskDto } from './dto/tasks.dto';

export const POSITION_GAP = 1024;

const TASK_INCLUDE = {
  assignee: { select: { id: true, name: true, avatarUrl: true } },
  creator: { select: { id: true, name: true, avatarUrl: true } },
  labels: { include: { label: true } },
  _count: { select: { comments: true, subtasks: true, attachments: true } },
  subtasks: {
    select: { id: true, title: true, status: true },
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.TaskInclude;

const TASK_DETAIL_INCLUDE = {
  ...TASK_INCLUDE,
  attachments: {
    include: { uploader: { select: { id: true, name: true, avatarUrl: true } } },
    orderBy: { createdAt: 'desc' as const },
  },
  sprint: true,
  parent: { select: { id: true, title: true } },
} satisfies Prisma.TaskInclude;

/**
 * Fractional ordering: each task holds a float `position` within its column.
 * Dropping between two cards takes their midpoint — a single-row update, no
 * renumbering. Gaps start at 1024 so midpoints stay precise for thousands of
 * moves before floats degrade (and a full column rebalance fixes that).
 */
@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
    private readonly projects: ProjectsService,
  ) {}

  async create(projectId: string, userId: string, dto: CreateTaskDto) {
    await this.projects.assertRole(projectId, userId, ProjectRole.MEMBER);
    if (dto.parentId) {
      const parent = await this.prisma.task.findFirst({
        where: { id: dto.parentId, projectId },
        select: { id: true, parentId: true },
      });
      if (!parent) throw new NotFoundException('Parent task not found');
      if (parent.parentId) throw new BadRequestException('Subtasks cannot be nested further');
    }

    const status = dto.status ?? TaskStatus.TODO;
    const last = await this.prisma.task.findFirst({
      where: { projectId, status, parentId: null },
      orderBy: { position: 'desc' },
      select: { position: true },
    });

    const task = await this.prisma.task.create({
      data: {
        title: dto.title,
        description: dto.description,
        status,
        priority: dto.priority,
        dueDate: dto.dueDate,
        estimate: dto.estimate,
        assigneeId: dto.assigneeId,
        parentId: dto.parentId,
        sprintId: dto.sprintId,
        position: (last?.position ?? 0) + POSITION_GAP,
        projectId,
        creatorId: userId,
        completedAt: status === TaskStatus.COMPLETED ? new Date() : null,
        labels: dto.labelIds?.length
          ? { create: dto.labelIds.map((labelId) => ({ labelId })) }
          : undefined,
      },
      include: TASK_INCLUDE,
    });

    this.activity.log({
      userId,
      action: ActivityAction.TASK_CREATED,
      projectId,
      taskId: task.id,
      data: { title: task.title },
    });
    if (dto.assigneeId && dto.assigneeId !== userId) {
      await this.notifyAssigned(task.id, task.title, projectId, dto.assigneeId, userId);
    }
    this.realtime.emitToProject(projectId, 'task:created', task);
    return task;
  }

  async findAllForProject(projectId: string, userId: string, query: QueryTasksDto) {
    await this.projects.assertRole(projectId, userId);
    const where = this.buildWhere(projectId, query);
    const orderBy: Prisma.TaskOrderByWithRelationInput = {
      [query.sort ?? 'position']: query.order ?? 'asc',
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.task.findMany({
        where,
        include: TASK_INCLUDE,
        orderBy,
        skip: query.skip,
        take: query.limit,
      }),
      this.prisma.task.count({ where }),
    ]);
    return paginate(items, total, query);
  }

  /** Full board in one query, grouped by column — used by the kanban view. */
  async board(projectId: string, userId: string) {
    await this.projects.assertRole(projectId, userId);
    const tasks = await this.prisma.task.findMany({
      where: { projectId, parentId: null },
      include: TASK_INCLUDE,
      orderBy: { position: 'asc' },
    });
    const columns: Record<TaskStatus, typeof tasks> = {
      TODO: [],
      IN_PROGRESS: [],
      REVIEW: [],
      COMPLETED: [],
    };
    for (const task of tasks) columns[task.status].push(task);
    return columns;
  }

  async findOne(taskId: string, userId: string) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: TASK_DETAIL_INCLUDE,
    });
    if (!task) throw new NotFoundException('Task not found');
    await this.projects.assertRole(task.projectId, userId);
    const activity = await this.activity.forTask(taskId);
    return { ...task, activity };
  }

  async update(taskId: string, userId: string, dto: UpdateTaskDto) {
    const existing = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!existing) throw new NotFoundException('Task not found');
    await this.projects.assertRole(existing.projectId, userId, ProjectRole.MEMBER);

    const { labelIds, ...fields } = dto;
    const becameCompleted =
      fields.status === TaskStatus.COMPLETED && existing.status !== TaskStatus.COMPLETED;
    const reopened =
      fields.status !== undefined &&
      fields.status !== TaskStatus.COMPLETED &&
      existing.status === TaskStatus.COMPLETED;

    const task = await this.prisma.task.update({
      where: { id: taskId },
      data: {
        ...fields,
        completedAt: becameCompleted ? new Date() : reopened ? null : undefined,
        labels:
          labelIds !== undefined
            ? { deleteMany: {}, create: labelIds.map((labelId) => ({ labelId })) }
            : undefined,
      },
      include: TASK_INCLUDE,
    });

    this.activity.log({
      userId,
      action: becameCompleted ? ActivityAction.TASK_COMPLETED : ActivityAction.TASK_UPDATED,
      projectId: task.projectId,
      taskId,
      data: { fields: Object.keys(fields), title: task.title },
    });
    if (
      dto.assigneeId &&
      dto.assigneeId !== existing.assigneeId &&
      dto.assigneeId !== userId
    ) {
      await this.notifyAssigned(taskId, task.title, task.projectId, dto.assigneeId, userId);
    }
    this.realtime.emitToProject(task.projectId, 'task:updated', task);
    return task;
  }

  async move(taskId: string, userId: string, dto: MoveTaskDto) {
    const existing = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!existing) throw new NotFoundException('Task not found');
    await this.projects.assertRole(existing.projectId, userId, ProjectRole.MEMBER);

    const position = await this.resolvePosition(existing.projectId, dto);
    const becameCompleted =
      dto.status === TaskStatus.COMPLETED && existing.status !== TaskStatus.COMPLETED;

    const task = await this.prisma.task.update({
      where: { id: taskId },
      data: {
        status: dto.status,
        position,
        completedAt: becameCompleted
          ? new Date()
          : dto.status !== TaskStatus.COMPLETED
            ? null
            : undefined,
      },
      include: TASK_INCLUDE,
    });

    if (existing.status !== dto.status) {
      this.activity.log({
        userId,
        action: becameCompleted ? ActivityAction.TASK_COMPLETED : ActivityAction.TASK_MOVED,
        projectId: task.projectId,
        taskId,
        data: { from: existing.status, to: dto.status, title: task.title },
      });
    }
    this.realtime.emitToProject(task.projectId, 'task:moved', {
      task,
      from: existing.status,
      actorId: userId,
    });
    return task;
  }

  async remove(taskId: string, userId: string): Promise<void> {
    const task = await this.prisma.task.findUnique({ where: { id: taskId } });
    if (!task) throw new NotFoundException('Task not found');
    await this.projects.assertRole(task.projectId, userId, ProjectRole.MEMBER);
    await this.prisma.task.delete({ where: { id: taskId } });
    this.activity.log({
      userId,
      action: ActivityAction.TASK_DELETED,
      projectId: task.projectId,
      data: { title: task.title },
    });
    this.realtime.emitToProject(task.projectId, 'task:deleted', {
      taskId,
      projectId: task.projectId,
      status: task.status,
    });
  }

  /** Tasks assigned to the current user across all projects. */
  async myTasks(userId: string, query: QueryTasksDto): Promise<Paginated<unknown>> {
    const where: Prisma.TaskWhereInput = {
      assigneeId: userId,
      project: { isArchived: false },
      ...(query.status ? { status: query.status } : { status: { not: TaskStatus.COMPLETED } }),
      ...(query.search ? { title: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.task.findMany({
        where,
        include: {
          ...TASK_INCLUDE,
          project: { select: { id: true, name: true, slug: true, color: true, icon: true } },
        },
        orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { priority: 'desc' }],
        skip: query.skip,
        take: query.limit,
      }),
      this.prisma.task.count({ where }),
    ]);
    return paginate(items, total, query);
  }

  // ─────────────── Internals ───────────────

  private buildWhere(projectId: string, query: QueryTasksDto): Prisma.TaskWhereInput {
    return {
      projectId,
      parentId: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
      ...(query.labelId ? { labels: { some: { labelId: query.labelId } } } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  private async resolvePosition(projectId: string, dto: MoveTaskDto): Promise<number> {
    const [after, before] = await Promise.all([
      dto.afterId
        ? this.prisma.task.findFirst({
            where: { id: dto.afterId, projectId },
            select: { position: true },
          })
        : null,
      dto.beforeId
        ? this.prisma.task.findFirst({
            where: { id: dto.beforeId, projectId },
            select: { position: true },
          })
        : null,
    ]);

    if (after && before) return (after.position + before.position) / 2;
    if (after) return after.position + POSITION_GAP;
    if (before) return before.position / 2;

    // Dropped into an empty column (or edges unknown): append to the end.
    const last = await this.prisma.task.findFirst({
      where: { projectId, status: dto.status, parentId: null },
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    return (last?.position ?? 0) + POSITION_GAP;
  }

  private async notifyAssigned(
    taskId: string,
    title: string,
    projectId: string,
    assigneeId: string,
    actorId: string,
  ): Promise<void> {
    this.activity.log({
      userId: actorId,
      action: ActivityAction.TASK_ASSIGNED,
      projectId,
      taskId,
      data: { assigneeId, title },
    });
    await this.notifications.notify({
      userId: assigneeId,
      actorId,
      type: NotificationType.TASK_ASSIGNED,
      title: `You were assigned "${title}"`,
      data: { taskId, projectId },
    });
  }
}
