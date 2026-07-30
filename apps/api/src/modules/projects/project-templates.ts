import { Priority, TaskStatus } from '@prisma/client';

export interface ProjectTemplate {
  key: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  labels: Array<{ name: string; color: string }>;
  tasks: Array<{
    title: string;
    description?: string;
    status: TaskStatus;
    priority: Priority;
    labels?: string[];
  }>;
}

/**
 * Built-in project templates. Stored in code (not DB) because they are
 * product content that ships with releases and benefits from code review.
 */
export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    key: 'blank',
    name: 'Blank project',
    description: 'Start from scratch with an empty board.',
    icon: 'file',
    color: '#6366f1',
    labels: [],
    tasks: [],
  },
  {
    key: 'software',
    name: 'Software development',
    description: 'A ready-to-go setup for shipping features: labels, workflow and starter tasks.',
    icon: 'code',
    color: '#8b5cf6',
    labels: [
      { name: 'feature', color: '#8b5cf6' },
      { name: 'bug', color: '#ef4444' },
      { name: 'tech-debt', color: '#f59e0b' },
      { name: 'design', color: '#ec4899' },
      { name: 'docs', color: '#10b981' },
    ],
    tasks: [
      {
        title: 'Set up repository & CI pipeline',
        description: 'Initialize the repo, configure linting and a CI workflow that runs on every PR.',
        status: TaskStatus.TODO,
        priority: Priority.HIGH,
        labels: ['tech-debt'],
      },
      {
        title: 'Design system foundations',
        description: 'Agree on tokens: colors, spacing, typography. Document them.',
        status: TaskStatus.TODO,
        priority: Priority.MEDIUM,
        labels: ['design'],
      },
      {
        title: 'Write project README',
        description: 'Cover setup, architecture and contribution guidelines.',
        status: TaskStatus.TODO,
        priority: Priority.LOW,
        labels: ['docs'],
      },
    ],
  },
  {
    key: 'sprint',
    name: 'Sprint board',
    description: 'A two-week sprint layout with planning and retro tasks included.',
    icon: 'zap',
    color: '#06b6d4',
    labels: [
      { name: 'sprint-goal', color: '#06b6d4' },
      { name: 'blocked', color: '#ef4444' },
      { name: 'stretch', color: '#a3a3a3' },
    ],
    tasks: [
      {
        title: 'Sprint planning',
        description: 'Define the sprint goal and commit to the backlog items.',
        status: TaskStatus.IN_PROGRESS,
        priority: Priority.URGENT,
        labels: ['sprint-goal'],
      },
      {
        title: 'Mid-sprint check-in',
        description: 'Review burn-down and unblock anything stuck in review.',
        status: TaskStatus.TODO,
        priority: Priority.MEDIUM,
      },
      {
        title: 'Sprint retrospective',
        description: 'What went well, what to improve, action items.',
        status: TaskStatus.TODO,
        priority: Priority.MEDIUM,
      },
    ],
  },
  {
    key: 'bugs',
    name: 'Bug tracking',
    description: 'Triage-focused board with severity labels for tracking defects.',
    icon: 'bug',
    color: '#ef4444',
    labels: [
      { name: 'critical', color: '#dc2626' },
      { name: 'major', color: '#f97316' },
      { name: 'minor', color: '#eab308' },
      { name: 'needs-repro', color: '#64748b' },
    ],
    tasks: [
      {
        title: 'Set up error monitoring',
        description: 'Wire up Sentry (or similar) so bugs surface before users report them.',
        status: TaskStatus.TODO,
        priority: Priority.HIGH,
        labels: ['major'],
      },
      {
        title: 'Define severity rubric',
        description: 'Document what critical/major/minor mean for this product.',
        status: TaskStatus.TODO,
        priority: Priority.MEDIUM,
      },
    ],
  },
];
