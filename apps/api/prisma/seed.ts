/* eslint-disable no-console */
import { PrismaClient, Priority, ProjectRole, TaskStatus, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  console.log('🌱 Seeding DevFlow AI…');

  const password = await bcrypt.hash('Password123', 12);

  const [admin, ada, linus] = await Promise.all([
    prisma.user.upsert({
      where: { email: 'admin@devflow.ai' },
      update: {},
      create: {
        email: 'admin@devflow.ai',
        name: 'Devon Admin',
        username: 'devon',
        passwordHash: password,
        role: UserRole.ADMIN,
        emailVerified: true,
        bio: 'Keeping the lights on.',
      },
    }),
    prisma.user.upsert({
      where: { email: 'ada@devflow.ai' },
      update: {},
      create: {
        email: 'ada@devflow.ai',
        name: 'Ada Lovelace',
        username: 'ada',
        passwordHash: password,
        emailVerified: true,
        bio: 'First programmer. Still shipping.',
      },
    }),
    prisma.user.upsert({
      where: { email: 'linus@devflow.ai' },
      update: {},
      create: {
        email: 'linus@devflow.ai',
        name: 'Linus Torvalds',
        username: 'linus',
        passwordHash: password,
        emailVerified: true,
        bio: 'Talk is cheap. Show me the code.',
      },
    }),
  ]);

  const existing = await prisma.project.findUnique({ where: { slug: 'devflow-launch' } });
  if (existing) {
    console.log('Seed project already exists — skipping.');
    return;
  }

  const project = await prisma.project.create({
    data: {
      name: 'DevFlow Launch',
      slug: 'devflow-launch',
      description: 'Everything needed to take DevFlow AI from beta to public launch.',
      status: 'ACTIVE',
      priority: Priority.HIGH,
      tags: ['launch', 'q3', 'product'],
      icon: 'rocket',
      color: '#6366f1',
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      ownerId: ada.id,
      members: {
        create: [
          { userId: ada.id, role: ProjectRole.OWNER },
          { userId: linus.id, role: ProjectRole.ADMIN },
          { userId: admin.id, role: ProjectRole.MEMBER },
        ],
      },
      labels: {
        create: [
          { name: 'feature', color: '#8b5cf6' },
          { name: 'bug', color: '#ef4444' },
          { name: 'design', color: '#ec4899' },
          { name: 'infra', color: '#f59e0b' },
        ],
      },
    },
    include: { labels: true },
  });

  const labelId = (name: string): string =>
    project.labels.find((l) => l.name === name)?.id as string;

  const tasks: Array<{
    title: string;
    description?: string;
    status: TaskStatus;
    priority: Priority;
    assigneeId?: string;
    dueInDays?: number;
    labels?: string[];
    completedDaysAgo?: number;
  }> = [
    {
      title: 'Design the marketing landing page',
      description: 'Hero, feature grid, social proof and pricing. Dark mode first.',
      status: TaskStatus.COMPLETED,
      priority: Priority.HIGH,
      assigneeId: ada.id,
      labels: ['design'],
      completedDaysAgo: 9,
    },
    {
      title: 'Implement OAuth sign-in (Google + GitHub)',
      status: TaskStatus.COMPLETED,
      priority: Priority.URGENT,
      assigneeId: linus.id,
      labels: ['feature'],
      completedDaysAgo: 6,
    },
    {
      title: 'Kanban board drag & drop polish',
      description: 'Match Linear-quality drag physics: lift shadow, smooth reorder, optimistic updates.',
      status: TaskStatus.COMPLETED,
      priority: Priority.HIGH,
      assigneeId: ada.id,
      labels: ['feature'],
      completedDaysAgo: 3,
    },
    {
      title: 'Realtime notifications over websockets',
      status: TaskStatus.REVIEW,
      priority: Priority.HIGH,
      assigneeId: linus.id,
      labels: ['feature'],
    },
    {
      title: 'AI sprint generation end-to-end',
      description: 'Generate a sprint plan with GPT and persist it as tasks in one click.',
      status: TaskStatus.IN_PROGRESS,
      priority: Priority.URGENT,
      assigneeId: ada.id,
      labels: ['feature'],
      dueInDays: 4,
    },
    {
      title: 'Fix avatar upload on Safari',
      status: TaskStatus.IN_PROGRESS,
      priority: Priority.MEDIUM,
      assigneeId: linus.id,
      labels: ['bug'],
      dueInDays: 2,
    },
    {
      title: 'Load-test the API at 10k concurrent users',
      status: TaskStatus.TODO,
      priority: Priority.HIGH,
      labels: ['infra'],
      dueInDays: 10,
    },
    {
      title: 'Write public API documentation',
      status: TaskStatus.TODO,
      priority: Priority.MEDIUM,
      assigneeId: admin.id,
      dueInDays: 14,
    },
    {
      title: 'Billing integration with Stripe',
      status: TaskStatus.TODO,
      priority: Priority.URGENT,
      labels: ['feature'],
      dueInDays: 7,
    },
    {
      title: 'Team chat message reactions',
      status: TaskStatus.TODO,
      priority: Priority.LOW,
      labels: ['feature'],
    },
  ];

  let position = 1024;
  for (const t of tasks) {
    const completedAt = t.completedDaysAgo
      ? new Date(Date.now() - t.completedDaysAgo * 24 * 60 * 60 * 1000)
      : null;
    await prisma.task.create({
      data: {
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        position,
        projectId: project.id,
        creatorId: ada.id,
        assigneeId: t.assigneeId,
        dueDate: t.dueInDays ? new Date(Date.now() + t.dueInDays * 24 * 60 * 60 * 1000) : null,
        completedAt,
        labels: t.labels?.length
          ? { create: t.labels.map((name) => ({ labelId: labelId(name) })) }
          : undefined,
      },
    });
    position += 1024;
  }

  await prisma.message.createMany({
    data: [
      {
        projectId: project.id,
        authorId: ada.id,
        body: 'Welcome to the launch project! 🚀 Board is seeded and ready.',
      },
      {
        projectId: project.id,
        authorId: linus.id,
        body: 'OAuth is merged. Reviewing the websocket PR next.',
      },
    ],
  });

  console.log('✅ Seed complete.');
  console.log('   admin@devflow.ai / Password123 (admin)');
  console.log('   ada@devflow.ai   / Password123');
  console.log('   linus@devflow.ai / Password123');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
