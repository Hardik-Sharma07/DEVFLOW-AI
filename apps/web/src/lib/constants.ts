import type { Priority, ProjectStatus, TaskStatus } from '@/types';

export const TASK_STATUSES: Array<{ value: TaskStatus; label: string; color: string }> = [
  { value: 'TODO', label: 'Todo', color: '#94a3b8' },
  { value: 'IN_PROGRESS', label: 'In Progress', color: '#f59e0b' },
  { value: 'REVIEW', label: 'Review', color: '#8b5cf6' },
  { value: 'COMPLETED', label: 'Completed', color: '#22c55e' },
];

export const PRIORITIES: Array<{ value: Priority; label: string; color: string }> = [
  { value: 'LOW', label: 'Low', color: '#64748b' },
  { value: 'MEDIUM', label: 'Medium', color: '#3b82f6' },
  { value: 'HIGH', label: 'High', color: '#f59e0b' },
  { value: 'URGENT', label: 'Urgent', color: '#ef4444' },
];

export const PROJECT_STATUSES: Array<{ value: ProjectStatus; label: string; color: string }> = [
  { value: 'PLANNING', label: 'Planning', color: '#94a3b8' },
  { value: 'ACTIVE', label: 'Active', color: '#22c55e' },
  { value: 'ON_HOLD', label: 'On Hold', color: '#f59e0b' },
  { value: 'COMPLETED', label: 'Completed', color: '#8b5cf6' },
];

export const statusMeta = (status: TaskStatus) =>
  TASK_STATUSES.find((s) => s.value === status) ?? TASK_STATUSES[0];

export const priorityMeta = (priority: Priority) =>
  PRIORITIES.find((p) => p.value === priority) ?? PRIORITIES[1];

export const projectStatusMeta = (status: ProjectStatus) =>
  PROJECT_STATUSES.find((s) => s.value === status) ?? PROJECT_STATUSES[0];

export const QUICK_EMOJIS = ['👍', '❤️', '🎉', '🚀', '😂', '👀', '🔥', '✅'];
