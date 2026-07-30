import { api } from '@/lib/api';
import type { BoardColumns, Paginated, Task, TaskDetail, TaskStatus } from '@/types';

export interface CreateTaskInput {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: string;
  dueDate?: string;
  estimate?: number;
  assigneeId?: string;
  parentId?: string;
  labelIds?: string[];
}

export interface UpdateTaskInput
  extends Partial<Omit<CreateTaskInput, 'parentId' | 'assigneeId' | 'dueDate'>> {
  assigneeId?: string | null;
  dueDate?: string | null;
}

export interface TaskFilters {
  status?: string;
  priority?: string;
  assigneeId?: string;
  labelId?: string;
  search?: string;
  sort?: string;
  order?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export const tasksService = {
  board: (projectId: string) =>
    api.get<BoardColumns>(`/projects/${projectId}/board`).then((r) => r.data),

  list: (projectId: string, filters: TaskFilters = {}) =>
    api
      .get<Paginated<Task>>(`/projects/${projectId}/tasks`, {
        params: Object.fromEntries(
          Object.entries(filters).filter(([, v]) => v !== undefined && v !== ''),
        ),
      })
      .then((r) => r.data),

  mine: (filters: TaskFilters = {}) =>
    api.get<Paginated<Task>>('/tasks/mine', { params: filters }).then((r) => r.data),

  get: (id: string) => api.get<TaskDetail>(`/tasks/${id}`).then((r) => r.data),

  create: (projectId: string, input: CreateTaskInput) =>
    api.post<Task>(`/projects/${projectId}/tasks`, input).then((r) => r.data),

  update: (id: string, input: UpdateTaskInput) =>
    api.patch<Task>(`/tasks/${id}`, input).then((r) => r.data),

  move: (id: string, status: TaskStatus, afterId?: string, beforeId?: string) =>
    api.patch<Task>(`/tasks/${id}/move`, { status, afterId, beforeId }).then((r) => r.data),

  remove: (id: string) => api.delete(`/tasks/${id}`).then((r) => r.data),
};
