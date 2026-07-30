import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ProjectRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { ProjectsService } from '../projects/projects.service';
import { ChatCursorDto, SendMessageDto } from './dto/chat.dto';

const MESSAGE_INCLUDE = {
  author: { select: { id: true, name: true, avatarUrl: true } },
  reactions: true,
} satisfies Prisma.MessageInclude;

const PAGE_SIZE = 50;

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly projects: ProjectsService,
  ) {}

  /** Cursor-paginated history, newest first (client reverses for display). */
  async history(projectId: string, userId: string, dto: ChatCursorDto) {
    await this.projects.assertRole(projectId, userId);
    const messages = await this.prisma.message.findMany({
      where: { projectId },
      include: MESSAGE_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE + 1,
      ...(dto.cursor ? { cursor: { id: dto.cursor }, skip: 1 } : {}),
    });
    const hasMore = messages.length > PAGE_SIZE;
    const items = hasMore ? messages.slice(0, PAGE_SIZE) : messages;
    const reads = await this.prisma.chatRead.findMany({
      where: { projectId },
      include: { user: { select: { id: true, name: true, avatarUrl: true } } },
    });
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id : null,
      reads,
    };
  }

  async send(projectId: string, userId: string, dto: SendMessageDto) {
    await this.projects.assertRole(projectId, userId, ProjectRole.MEMBER);
    const message = await this.prisma.message.create({
      data: { projectId, authorId: userId, body: dto.body, imageUrl: dto.imageUrl },
      include: MESSAGE_INCLUDE,
    });
    await this.markRead(projectId, userId);
    this.realtime.emitToProject(projectId, 'chat:message', message);
    return message;
  }

  async react(messageId: string, userId: string, emoji: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, projectId: true },
    });
    if (!message) throw new NotFoundException('Message not found');
    await this.projects.assertRole(message.projectId, userId);

    const existing = await this.prisma.messageReaction.findUnique({
      where: { messageId_userId_emoji: { messageId, userId, emoji } },
    });
    if (existing) {
      await this.prisma.messageReaction.delete({
        where: { messageId_userId_emoji: { messageId, userId, emoji } },
      });
    } else {
      await this.prisma.messageReaction.create({ data: { messageId, userId, emoji } });
    }
    const reactions = await this.prisma.messageReaction.findMany({ where: { messageId } });
    this.realtime.emitToProject(message.projectId, 'chat:reaction', { messageId, reactions });
    return reactions;
  }

  /** Advances the caller's read cursor and broadcasts seen status. */
  async markRead(projectId: string, userId: string) {
    await this.projects.assertRole(projectId, userId);
    const read = await this.prisma.chatRead.upsert({
      where: { projectId_userId: { projectId, userId } },
      create: { projectId, userId },
      update: { lastReadAt: new Date() },
      include: { user: { select: { id: true, name: true, avatarUrl: true } } },
    });
    this.realtime.emitToProject(projectId, 'chat:read', read);
    return read;
  }

  async remove(messageId: string, userId: string): Promise<void> {
    const message = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!message) throw new NotFoundException('Message not found');
    if (message.authorId !== userId) {
      throw new ForbiddenException('You can only delete your own messages');
    }
    await this.prisma.message.delete({ where: { id: messageId } });
    this.realtime.emitToProject(message.projectId, 'chat:deleted', { messageId });
  }
}
