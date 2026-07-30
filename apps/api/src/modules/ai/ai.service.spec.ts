import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AiService } from './ai.service';
import { AiCapability } from './ai-prompts';
import { AI_PROVIDER, AiProvider } from './providers/ai-provider.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ActivityService } from '../activity/activity.service';
import { AiContextBuilder } from './ai-context.builder';

describe('AiService', () => {
  let service: AiService;

  const provider: AiProvider = {
    name: 'stub',
    isConfigured: () => true,
    complete: jest.fn().mockResolvedValue('# Generated content'),
  };
  const prisma = {
    sprint: { create: jest.fn() },
    task: { findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
  };
  const projects = { assertRole: jest.fn() };
  const notifications = { notify: jest.fn() };
  const activity = { log: jest.fn() };
  const contextBuilder = { build: jest.fn().mockResolvedValue('# Project context') };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: AI_PROVIDER, useValue: provider },
        { provide: PrismaService, useValue: prisma },
        { provide: ProjectsService, useValue: projects },
        { provide: NotificationsService, useValue: notifications },
        { provide: ActivityService, useValue: activity },
        { provide: AiContextBuilder, useValue: contextBuilder },
      ],
    }).compile();
    service = moduleRef.get(AiService);
  });

  it('requires a projectId for project-grounded capabilities', async () => {
    await expect(service.generate('u1', { type: AiCapability.PLAN })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('requires input for meeting notes and commit messages', async () => {
    await expect(
      service.generate('u1', { type: AiCapability.MEETING_NOTES }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('grounds project generations in the built context and notifies on completion', async () => {
    const result = await service.generate('u1', {
      type: AiCapability.SUMMARY,
      projectId: 'p1',
    });

    expect(projects.assertRole).toHaveBeenCalledWith('p1', 'u1');
    expect(contextBuilder.build).toHaveBeenCalledWith('p1');
    expect(result.content).toEqual('# Generated content');
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1', type: 'AI_COMPLETED' }),
    );
  });

  it('applies a generated sprint: creates the sprint and its tasks', async () => {
    (provider.complete as jest.Mock).mockResolvedValue(
      JSON.stringify({
        name: 'Sprint 1',
        goal: 'Ship auth',
        tasks: [
          { title: 'Login page', priority: 'HIGH', estimate: 4 },
          { title: 'OAuth callback', priority: 'URGENT' },
        ],
      }),
    );
    prisma.sprint.create.mockResolvedValue({ id: 's1', name: 'Sprint 1' });
    prisma.task.findFirst.mockResolvedValue({ position: 1024 });
    prisma.task.create.mockResolvedValue({ id: 't-new' });

    const result = await service.generate('u1', {
      type: AiCapability.SPRINT,
      projectId: 'p1',
      apply: true,
    });

    expect(prisma.sprint.create).toHaveBeenCalledTimes(1);
    expect(prisma.task.create).toHaveBeenCalledTimes(2);
    expect(result.applied).toEqual({ sprint: { id: 's1', name: 'Sprint 1' }, tasksCreated: 2 });
  });
});
