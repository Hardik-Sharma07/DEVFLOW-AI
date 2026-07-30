import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ActivityAction,
  InvitationStatus,
  NotificationType,
  ProjectRole,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ActivityService } from '../activity/activity.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { ProjectsService } from './projects.service';
import { addDays, generateToken } from '../../common/utils/tokens.util';

const INVITE_TTL_DAYS = 7;

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
    private readonly realtime: RealtimeGateway,
    private readonly projects: ProjectsService,
  ) {}

  async invite(projectId: string, inviterId: string, email: string, role: ProjectRole) {
    await this.projects.assertRole(projectId, inviterId, ProjectRole.ADMIN);
    if (role === ProjectRole.OWNER) throw new BadRequestException('Cannot invite as owner');

    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { id: true, name: true },
    });
    const inviter = await this.prisma.user.findUniqueOrThrow({
      where: { id: inviterId },
      select: { id: true, name: true },
    });

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      const membership = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: existingUser.id } },
      });
      if (membership) throw new BadRequestException('This user is already a project member');
    }

    const pending = await this.prisma.invitation.findFirst({
      where: { projectId, email, status: InvitationStatus.PENDING },
    });
    if (pending) throw new BadRequestException('An invitation is already pending for this email');

    const { token } = generateToken();
    const invitation = await this.prisma.invitation.create({
      data: {
        email,
        projectId,
        role,
        token,
        invitedById: inviterId,
        expiresAt: addDays(new Date(), INVITE_TTL_DAYS),
      },
    });

    await this.mail.sendProjectInviteEmail(email, inviter.name, project.name, token);
    if (existingUser) {
      await this.notifications.notify({
        userId: existingUser.id,
        actorId: inviterId,
        type: NotificationType.PROJECT_INVITE,
        title: `${inviter.name} invited you to ${project.name}`,
        data: { projectId, invitationToken: token },
      });
    }
    return invitation;
  }

  async listForProject(projectId: string, userId: string) {
    await this.projects.assertRole(projectId, userId, ProjectRole.ADMIN);
    return this.prisma.invitation.findMany({
      where: { projectId, status: InvitationStatus.PENDING },
      include: { invitedBy: { select: { id: true, name: true, avatarUrl: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listMine(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true },
    });
    return this.prisma.invitation.findMany({
      where: { email: user.email, status: InvitationStatus.PENDING, expiresAt: { gt: new Date() } },
      include: {
        project: { select: { id: true, name: true, slug: true, icon: true, color: true } },
        invitedBy: { select: { id: true, name: true, avatarUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revoke(projectId: string, invitationId: string, userId: string): Promise<void> {
    await this.projects.assertRole(projectId, userId, ProjectRole.ADMIN);
    await this.prisma.invitation.deleteMany({ where: { id: invitationId, projectId } });
  }

  async getByToken(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { token },
      include: {
        project: { select: { id: true, name: true, slug: true, icon: true, color: true, description: true } },
        invitedBy: { select: { id: true, name: true, avatarUrl: true } },
      },
    });
    if (!invitation) throw new NotFoundException('Invitation not found');
    return invitation;
  }

  async accept(token: string, userId: string) {
    const invitation = await this.getByToken(token);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException('This invitation is no longer valid');
    }
    if (invitation.expiresAt < new Date()) {
      await this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException('This invitation has expired');
    }
    if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new BadRequestException('This invitation was sent to a different email address');
    }

    await this.prisma.$transaction([
      this.prisma.projectMember.upsert({
        where: { projectId_userId: { projectId: invitation.projectId, userId } },
        create: { projectId: invitation.projectId, userId, role: invitation.role },
        update: {},
      }),
      this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.ACCEPTED },
      }),
    ]);

    this.activity.log({
      userId,
      action: ActivityAction.MEMBER_JOINED,
      projectId: invitation.projectId,
    });
    await this.notifications.notify({
      userId: invitation.invitedById,
      actorId: userId,
      type: NotificationType.MEMBER_JOINED,
      title: `${user.name} joined ${invitation.project.name}`,
      data: { projectId: invitation.projectId },
    });
    this.realtime.emitToProject(invitation.projectId, 'member:joined', {
      projectId: invitation.projectId,
      user: { id: user.id, name: user.name, avatarUrl: user.avatarUrl },
    });
    return { projectId: invitation.projectId, slug: invitation.project.slug };
  }

  async decline(token: string, userId: string): Promise<void> {
    const invitation = await this.getByToken(token);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new BadRequestException('This invitation was sent to a different email address');
    }
    await this.prisma.invitation.update({
      where: { id: invitation.id },
      data: { status: InvitationStatus.DECLINED },
    });
  }
}
