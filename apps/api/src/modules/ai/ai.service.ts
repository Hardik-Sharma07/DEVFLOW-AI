import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import {
  ActivityAction,
  NotificationType,
  Priority,
  ProjectRole,
  TaskStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ActivityService } from '../activity/activity.service';
import { AI_PROVIDER, AiProvider } from './providers/ai-provider.interface';
import { AiCapability, CAPABILITY_PROMPTS } from './ai-prompts';
import { AiContextBuilder } from './ai-context.builder';
import { GenerateDto } from './dto/ai.dto';
import { POSITION_GAP } from '../tasks/tasks.service';

interface SprintPlan {
  name: string;
  goal: string;
  tasks: Array<{ title: string; description?: string; priority?: string; estimate?: number }>;
}

interface PrioritySuggestions {
  suggestions: Array<{
    taskId: string;
    title: string;
    currentPriority: string;
    suggestedPriority: string;
    reason: string;
  }>;
}

const PROJECT_REQUIRED: AiCapability[] = [
  AiCapability.PLAN,
  AiCapability.SPRINT,
  AiCapability.README,
  AiCapability.DOCUMENTATION,
  AiCapability.CHANGELOG,
  AiCapability.SUMMARY,
  AiCapability.PRIORITIES,
  AiCapability.ESTIMATE,
  AiCapability.DELAYS,
  AiCapability.QUESTION,
  AiCapability.TEST_CASES,
  AiCapability.RELEASE_NOTES,
];

const INPUT_REQUIRED: AiCapability[] = [AiCapability.MEETING_NOTES, AiCapability.COMMIT_MESSAGE];

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
    private readonly contextBuilder: AiContextBuilder,
  ) {}

  status() {
    return { provider: this.provider.name, configured: this.provider.isConfigured() };
  }

  capabilities() {
    return Object.values(AiCapability);
  }

  async generate(userId: string, dto: GenerateDto) {
    if (PROJECT_REQUIRED.includes(dto.type) && !dto.projectId) {
      throw new BadRequestException(`"${dto.type}" requires a projectId`);
    }
    if (INPUT_REQUIRED.includes(dto.type) && !dto.input?.trim()) {
      throw new BadRequestException(`"${dto.type}" requires input text`);
    }

    let context = '';
    if (dto.projectId) {
      await this.projects.assertRole(dto.projectId, userId);
      context = await this.contextBuilder.build(dto.projectId);
    }

    const prompt = CAPABILITY_PROMPTS[dto.type];
    const raw = await this.provider.complete(
      [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.buildUser(context, dto.input) },
      ],
      { json: prompt.json, temperature: prompt.temperature, maxTokens: 3000 },
    );

    let applied: unknown = null;
    if (dto.apply && dto.projectId) {
      if (dto.type === AiCapability.SPRINT) {
        applied = await this.applySprint(dto.projectId, userId, raw);
      } else if (dto.type === AiCapability.PRIORITIES) {
        applied = await this.applyPriorities(dto.projectId, userId, raw);
      }
    }

    if (dto.projectId) {
      this.activity.log({
        userId,
        action: ActivityAction.AI_GENERATED,
        projectId: dto.projectId,
        data: { type: dto.type, applied: Boolean(applied) },
      });
      await this.notifications.notify({
        userId,
        type: NotificationType.AI_COMPLETED,
        title: `AI ${dto.type.replace(/_/g, ' ')} is ready`,
        data: { projectId: dto.projectId, type: dto.type },
      });
    }

    return {
      type: dto.type,
      content: raw,
      applied,
      provider: this.provider.name,
    };
  }

  /** Parses the model's sprint JSON and persists sprint + tasks atomically. */
  private async applySprint(projectId: string, userId: string, raw: string) {
    await this.projects.assertRole(projectId, userId, ProjectRole.MEMBER);
    const plan = this.parseJson<SprintPlan>(raw);
    if (!plan?.name || !Array.isArray(plan.tasks)) {
      throw new BadRequestException('AI returned an invalid sprint plan — try again');
    }

    const start = new Date();
    const end = new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000);
    const sprint = await this.prisma.sprint.create({
      data: { name: plan.name, goal: plan.goal, startDate: start, endDate: end, projectId },
    });

    const last = await this.prisma.task.findFirst({
      where: { projectId, status: TaskStatus.TODO, parentId: null },
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    let position = (last?.position ?? 0) + POSITION_GAP;

    const createdTasks = [];
    for (const task of plan.tasks.slice(0, 15)) {
      if (!task.title) continue;
      createdTasks.push(
        await this.prisma.task.create({
          data: {
            title: task.title.slice(0, 200),
            description: task.description,
            priority: this.toPriority(task.priority),
            estimate: typeof task.estimate === 'number' ? task.estimate : undefined,
            status: TaskStatus.TODO,
            position,
            projectId,
            creatorId: userId,
            sprintId: sprint.id,
          },
        }),
      );
      position += POSITION_GAP;
    }

    this.activity.log({
      userId,
      action: ActivityAction.SPRINT_CREATED,
      projectId,
      data: { name: sprint.name, tasks: createdTasks.length },
    });
    return { sprint, tasksCreated: createdTasks.length };
  }

  private async applyPriorities(projectId: string, userId: string, raw: string) {
    await this.projects.assertRole(projectId, userId, ProjectRole.MEMBER);
    const parsed = this.parseJson<PrioritySuggestions>(raw);
    if (!parsed?.suggestions?.length) return { updated: 0 };

    let updated = 0;
    for (const suggestion of parsed.suggestions) {
      const priority = this.toPriority(suggestion.suggestedPriority, null);
      if (!priority || !suggestion.taskId) continue;
      const result = await this.prisma.task.updateMany({
        where: { id: suggestion.taskId, projectId },
        data: { priority },
      });
      updated += result.count;
    }
    return { updated };
  }

  private parseJson<T>(raw: string): T | null {
    try {
      const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '');
      return JSON.parse(cleaned) as T;
    } catch (err) {
      this.logger.warn(`Failed to parse AI JSON: ${(err as Error).message}`);
      return null;
    }
  }

  private toPriority(value: string | undefined, fallback: Priority | null = Priority.MEDIUM) {
    const upper = value?.toUpperCase();
    if (upper && upper in Priority) return upper as Priority;
    return fallback ?? undefined;
  }
}
