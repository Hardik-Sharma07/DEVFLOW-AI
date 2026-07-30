import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityAction, NotificationType, Prisma, ProjectRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { ProjectsService } from '../projects/projects.service';
import { CreateCommentDto, UpdateCommentDto } from './dto/comments.dto';

const COMMENT_INCLUDE = {
  author: { select: { id: true, name: true, avatarUrl: true } },
  replies: {
    include: { author: { select: { id: true, name: true, avatarUrl: true } } },
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.CommentInclude;

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
    private readonly projects: ProjectsService,
  ) {}

  async listForTask(taskId: string, userId: string) {
    const task = await this.getTask(taskId);
    await this.projects.assertRole(task.projectId, userId);
    return this.prisma.comment.findMany({
      where: { taskId, parentId: null },
      include: COMMENT_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(taskId: string, userId: string, dto: CreateCommentDto) {
    const task = await this.getTask(taskId);
    await this.projects.assertRole(task.projectId, userId, ProjectRole.MEMBER);

    const author = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, name: true },
    });

    const comment = await this.prisma.comment.create({
      data: {
        body: dto.body,
        taskId,
        authorId: userId,
        parentId: dto.parentId,
        mentions: dto.mentions ?? [],
      },
      include: COMMENT_INCLUDE,
    });

    this.activity.log({
      userId,
      action: ActivityAction.COMMENT_ADDED,
      projectId: task.projectId,
      taskId,
      data: { taskTitle: task.title },
    });

    // Notify mentioned members (validated against project membership).
    if (dto.mentions?.length) {
      const validMembers = await this.prisma.projectMember.findMany({
        where: { projectId: task.projectId, userId: { in: dto.mentions } },
        select: { userId: true },
      });
      await this.notifications.notifyMany(
        validMembers.map((m) => m.userId).filter((id) => id !== userId),
        {
          actorId: userId,
          type: NotificationType.MENTION,
          title: `${author.name} mentioned you on "${task.title}"`,
          data: { taskId, projectId: task.projectId },
        },
      );
    }

    // Notify the assignee about new discussion on their task.
    if (task.assigneeId && task.assigneeId !== userId && !dto.mentions?.includes(task.assigneeId)) {
      await this.notifications.notify({
        userId: task.assigneeId,
        actorId: userId,
        type: NotificationType.COMMENT_ADDED,
        title: `${author.name} commented on "${task.title}"`,
        data: { taskId, projectId: task.projectId },
      });
    }

    this.realtime.emitToProject(task.projectId, 'comment:created', { taskId, comment });
    return comment;
  }

  async update(commentId: string, userId: string, dto: UpdateCommentDto) {
    const comment = await this.prisma.comment.findUnique({ where: { id: commentId } });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId !== userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }
    return this.prisma.comment.update({
      where: { id: commentId },
      data: { body: dto.body },
      include: COMMENT_INCLUDE,
    });
  }

  async remove(commentId: string, userId: string): Promise<void> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      include: { task: { select: { projectId: true } } },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId !== userId) {
      const membership = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: comment.task.projectId, userId } },
      });
      if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
        throw new ForbiddenException('You can only delete your own comments');
      }
    }
    await this.prisma.comment.delete({ where: { id: commentId } });
  }

  private async getTask(taskId: string) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true, title: true, projectId: true, assigneeId: true },
    });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }
}
