import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../../prisma/prisma.service';

interface SocketUser {
  id: string;
  name: string;
  avatarUrl: string | null;
}

/**
 * Single Socket.io gateway for the whole app.
 *
 * Room model:
 *  - `user:{id}`    → personal room for notifications, delivered to every device.
 *  - `project:{id}` → per-project room for board updates, chat, presence, typing.
 *
 * Domain services inject this gateway and call the emit helpers — keeping
 * realtime a thin transport layer with zero business logic.
 */
@WebSocketGateway({
  cors: { origin: true, credentials: true },
  transports: ['websocket', 'polling'],
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);
  /** userId → connected socket ids (a user may have multiple tabs/devices). */
  private readonly userSockets = new Map<string, Set<string>>();
  /** socketId → user descriptor for presence payloads. */
  private readonly socketUsers = new Map<string, SocketUser>();

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ??
        client.handshake.headers.authorization?.replace('Bearer ', '');
      if (!token) throw new Error('missing token');

      const payload = await this.jwt.verifyAsync<{ sub: string }>(token, {
        secret: this.config.getOrThrow<string>('jwt.accessSecret'),
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, name: true, avatarUrl: true, isActive: true },
      });
      if (!user || !user.isActive) throw new Error('user not found');

      client.data.userId = user.id;
      this.socketUsers.set(client.id, { id: user.id, name: user.name, avatarUrl: user.avatarUrl });

      const sockets = this.userSockets.get(user.id) ?? new Set<string>();
      sockets.add(client.id);
      this.userSockets.set(user.id, sockets);

      await client.join(`user:${user.id}`);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { lastSeenAt: new Date() },
      });
    } catch {
      client.emit('error', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket): Promise<void> {
    const userId = client.data.userId as string | undefined;
    this.socketUsers.delete(client.id);
    if (!userId) return;

    const sockets = this.userSockets.get(userId);
    sockets?.delete(client.id);
    if (sockets && sockets.size === 0) {
      this.userSockets.delete(userId);
      await this.prisma.user
        .update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined);
    }
    // Update presence for all project rooms the socket was in.
    for (const room of client.rooms) {
      if (room.startsWith('project:')) this.emitPresence(room.slice('project:'.length));
    }
  }

  // ─────────────── client → server ───────────────

  @SubscribeMessage('project:join')
  async onJoinProject(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { projectId: string },
  ): Promise<void> {
    const userId = client.data.userId as string | undefined;
    if (!userId || !body?.projectId) return;
    const member = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: body.projectId, userId } },
    });
    if (!member) return;
    await client.join(`project:${body.projectId}`);
    this.emitPresence(body.projectId);
  }

  @SubscribeMessage('project:leave')
  async onLeaveProject(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { projectId: string },
  ): Promise<void> {
    if (!body?.projectId) return;
    await client.leave(`project:${body.projectId}`);
    this.emitPresence(body.projectId);
  }

  @SubscribeMessage('chat:typing')
  onTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { projectId: string; isTyping: boolean },
  ): void {
    const user = this.socketUsers.get(client.id);
    if (!user || !body?.projectId) return;
    client.to(`project:${body.projectId}`).emit('chat:typing', {
      projectId: body.projectId,
      user,
      isTyping: Boolean(body.isTyping),
    });
  }

  // ─────────────── server → client helpers ───────────────

  emitToUser(userId: string, event: string, payload: unknown): void {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  emitToProject(projectId: string, event: string, payload: unknown): void {
    this.server?.to(`project:${projectId}`).emit(event, payload);
  }

  isUserOnline(userId: string): boolean {
    return this.userSockets.has(userId);
  }

  private emitPresence(projectId: string): void {
    const room = this.server?.sockets.adapter.rooms.get(`project:${projectId}`);
    const users = new Map<string, SocketUser>();
    if (room) {
      for (const socketId of room) {
        const user = this.socketUsers.get(socketId);
        if (user) users.set(user.id, user);
      }
    }
    this.emitToProject(projectId, 'presence:update', {
      projectId,
      users: Array.from(users.values()),
    });
  }
}
