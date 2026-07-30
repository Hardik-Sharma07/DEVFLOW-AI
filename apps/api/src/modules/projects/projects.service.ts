import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActivityAction, Prisma, ProjectMember, ProjectRole } from '@prisma/client';
import slugify from 'slugify';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { Paginated, paginate } from '../../common/dto/pagination.dto';
import {
  CreateLabelDto,
  CreateProjectDto,
  QueryProjectsDto,
  UpdateLabelDto,
  UpdateProjectDto,
} from './dto/projects.dto';
import { PROJECT_TEMPLATES } from './project-templates';

const MEMBER_INCLUDE = {
  user: { select: { id: true, name: true, email: true, avatarUrl: true, lastSeenAt: true } },
} satisfies Prisma.ProjectMemberInclude;

const ROLE_WEIGHT: Record<ProjectRole, number> = {
  VIEWER: 0,
  MEMBER: 1,
  ADMIN: 2,
  OWNER: 3,
};

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  // ─────────────── Access control helpers ───────────────

  /** Asserts membership with at least `minRole` and returns the membership. */
  async assertRole(
    projectId: string,
    userId: string,
    minRole: ProjectRole = ProjectRole.VIEWER,
  ): Promise<ProjectMember> {
    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });
    if (!membership) throw new ForbiddenException('You are not a member of this project');
    if (ROLE_WEIGHT[membership.role] < ROLE_WEIGHT[minRole]) {
      throw new ForbiddenException(`This action requires the ${minRole.toLowerCase()} role`);
    }
    return membership;
  }

  // ─────────────── Templates ───────────────

  getTemplates() {
    return PROJECT_TEMPLATES.map(({ key, name, description, icon, color }) => ({
      key,
      name,
      description,
      icon,
      color,
    }));
  }

  // ─────────────── CRUD ───────────────

  async create(userId: string, dto: CreateProjectDto) {
    const template = dto.templateKey
      ? PROJECT_TEMPLATES.find((t) => t.key === dto.templateKey)
      : undefined;
    if (dto.templateKey && !template) throw new BadRequestException('Unknown template');

    const slug = await this.uniqueSlug(dto.name);
    const project = await this.prisma.project.create({
      data: {
        name: dto.name,
        slug,
        description: dto.description,
        status: dto.status,
        priority: dto.priority,
        tags: dto.tags ?? [],
        icon: dto.icon ?? template?.icon ?? 'folder',
        color: dto.color ?? template?.color ?? '#6366f1',
        dueDate: dto.dueDate,
        ownerId: userId,
        members: { create: { userId, role: ProjectRole.OWNER } },
      },
    });

    if (template && (template.labels.length || template.tasks.length)) {
      const labels = await Promise.all(
        template.labels.map((label) =>
          this.prisma.label.create({ data: { ...label, projectId: project.id } }),
        ),
      );
      const labelByName = new Map(labels.map((l) => [l.name, l.id]));
      let position = 1024;
      for (const task of template.tasks) {
        await this.prisma.task.create({
          data: {
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            position,
            projectId: project.id,
            creatorId: userId,
            labels: {
              create: (task.labels ?? [])
                .map((name) => labelByName.get(name))
                .filter((id): id is string => Boolean(id))
                .map((labelId) => ({ labelId })),
            },
          },
        });
        position += 1024;
      }
    }

    this.activity.log({
      userId,
      action: ActivityAction.PROJECT_CREATED,
      projectId: project.id,
      data: { name: project.name },
    });
    return this.findOne(project.id, userId);
  }

  async findAll(userId: string, query: QueryProjectsDto): Promise<Paginated<unknown>> {
    const where: Prisma.ProjectWhereInput = {
      members: { some: { userId } },
      isArchived: query.archived ?? false,
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.tag ? { tags: { has: query.tag } } : {}),
      ...(query.favorites ? { favorites: { some: { userId } } } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.ProjectOrderByWithRelationInput = {
      [query.sort ?? 'updatedAt']: query.order ?? 'desc',
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.project.findMany({
        where,
        orderBy,
        skip: query.skip,
        take: query.limit,
        include: {
          owner: { select: { id: true, name: true, avatarUrl: true } },
          members: { include: MEMBER_INCLUDE, take: 5 },
          favorites: { where: { userId }, select: { userId: true } },
          _count: {
            select: { tasks: true, members: true },
          },
        },
      }),
      this.prisma.project.count({ where }),
    ]);

    const withProgress = await Promise.all(
      items.map(async (project) => {
        const completed = await this.prisma.task.count({
          where: { projectId: project.id, status: 'COMPLETED' },
        });
        return {
          ...project,
          isFavorite: project.favorites.length > 0,
          favorites: undefined,
          completedTasks: completed,
        };
      }),
    );
    return paginate(withProgress, total, query);
  }

  async findOne(projectId: string, userId: string) {
    await this.assertRole(projectId, userId);
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        owner: { select: { id: true, name: true, avatarUrl: true } },
        members: { include: MEMBER_INCLUDE, orderBy: { joinedAt: 'asc' } },
        labels: { orderBy: { name: 'asc' } },
        sprints: { orderBy: { startDate: 'desc' } },
        repositories: true,
        favorites: { where: { userId }, select: { userId: true } },
        _count: { select: { tasks: true, files: true, messages: true } },
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return { ...project, isFavorite: project.favorites.length > 0, favorites: undefined };
  }

  async update(projectId: string, userId: string, dto: UpdateProjectDto) {
    await this.assertRole(projectId, userId, ProjectRole.ADMIN);
    const project = await this.prisma.project.update({
      where: { id: projectId },
      data: dto,
    });
    this.activity.log({
      userId,
      action: ActivityAction.PROJECT_UPDATED,
      projectId,
      data: { fields: Object.keys(dto) },
    });
    this.realtime.emitToProject(projectId, 'project:updated', project);
    return project;
  }

  async setArchived(projectId: string, userId: string, archived: boolean) {
    await this.assertRole(projectId, userId, ProjectRole.ADMIN);
    const project = await this.prisma.project.update({
      where: { id: projectId },
      data: { isArchived: archived },
    });
    this.activity.log({
      userId,
      action: archived ? ActivityAction.PROJECT_ARCHIVED : ActivityAction.PROJECT_RESTORED,
      projectId,
    });
    this.realtime.emitToProject(projectId, 'project:updated', project);
    return project;
  }

  async remove(projectId: string, userId: string): Promise<void> {
    await this.assertRole(projectId, userId, ProjectRole.OWNER);
    await this.prisma.project.delete({ where: { id: projectId } });
  }

  // ─────────────── Favorites ───────────────

  async setFavorite(projectId: string, userId: string, favorite: boolean) {
    await this.assertRole(projectId, userId);
    if (favorite) {
      await this.prisma.favorite.upsert({
        where: { userId_projectId: { userId, projectId } },
        create: { userId, projectId },
        update: {},
      });
    } else {
      await this.prisma.favorite.deleteMany({ where: { userId, projectId } });
    }
    return { success: true };
  }

  // ─────────────── Members ───────────────

  async listMembers(projectId: string, userId: string) {
    await this.assertRole(projectId, userId);
    return this.prisma.projectMember.findMany({
      where: { projectId },
      include: MEMBER_INCLUDE,
      orderBy: { joinedAt: 'asc' },
    });
  }

  async updateMemberRole(projectId: string, actorId: string, memberId: string, role: ProjectRole) {
    await this.assertRole(projectId, actorId, ProjectRole.ADMIN);
    if (role === ProjectRole.OWNER) {
      throw new BadRequestException('Ownership transfer is not supported via this endpoint');
    }
    const target = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: memberId } },
    });
    if (!target) throw new NotFoundException('Member not found');
    if (target.role === ProjectRole.OWNER) {
      throw new BadRequestException('The project owner role cannot be changed');
    }
    const updated = await this.prisma.projectMember.update({
      where: { projectId_userId: { projectId, userId: memberId } },
      data: { role },
      include: MEMBER_INCLUDE,
    });
    this.activity.log({
      userId: actorId,
      action: ActivityAction.MEMBER_ROLE_CHANGED,
      projectId,
      data: { memberId, role },
    });
    this.realtime.emitToProject(projectId, 'member:updated', updated);
    return updated;
  }

  async removeMember(projectId: string, actorId: string, memberId: string): Promise<void> {
    const isSelf = actorId === memberId;
    if (!isSelf) await this.assertRole(projectId, actorId, ProjectRole.ADMIN);
    const target = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: memberId } },
    });
    if (!target) throw new NotFoundException('Member not found');
    if (target.role === ProjectRole.OWNER) {
      throw new BadRequestException('The owner cannot leave their own project — delete it instead');
    }
    await this.prisma.projectMember.delete({
      where: { projectId_userId: { projectId, userId: memberId } },
    });
    this.activity.log({
      userId: actorId,
      action: ActivityAction.MEMBER_LEFT,
      projectId,
      data: { memberId },
    });
    this.realtime.emitToProject(projectId, 'member:removed', { projectId, userId: memberId });
  }

  // ─────────────── Labels ───────────────

  async listLabels(projectId: string, userId: string) {
    await this.assertRole(projectId, userId);
    return this.prisma.label.findMany({ where: { projectId }, orderBy: { name: 'asc' } });
  }

  async createLabel(projectId: string, userId: string, dto: CreateLabelDto) {
    await this.assertRole(projectId, userId, ProjectRole.MEMBER);
    return this.prisma.label.create({
      data: { projectId, name: dto.name, color: dto.color ?? '#8b5cf6' },
    });
  }

  async updateLabel(projectId: string, labelId: string, userId: string, dto: UpdateLabelDto) {
    await this.assertRole(projectId, userId, ProjectRole.MEMBER);
    const label = await this.prisma.label.findFirst({ where: { id: labelId, projectId } });
    if (!label) throw new NotFoundException('Label not found');
    return this.prisma.label.update({ where: { id: labelId }, data: dto });
  }

  async removeLabel(projectId: string, labelId: string, userId: string): Promise<void> {
    await this.assertRole(projectId, userId, ProjectRole.MEMBER);
    await this.prisma.label.deleteMany({ where: { id: labelId, projectId } });
  }

  // ─────────────── Internals ───────────────

  private async uniqueSlug(name: string): Promise<string> {
    const base =
      slugify(name, { lower: true, strict: true }).slice(0, 48) ||
      `project-${randomBytes(3).toString('hex')}`;
    const existing = await this.prisma.project.findUnique({ where: { slug: base } });
    if (!existing) return base;
    return `${base}-${randomBytes(3).toString('hex')}`;
  }
}
