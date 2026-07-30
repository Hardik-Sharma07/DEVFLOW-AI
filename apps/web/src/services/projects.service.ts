import { api } from '@/lib/api';
import type {
  Invitation,
  Label,
  Paginated,
  Project,
  ProjectMember,
  ProjectRole,
  ActivityEvent,
} from '@/types';

export interface ProjectFilters {
  search?: string;
  status?: string;
  priority?: string;
  tag?: string;
  sort?: string;
  order?: 'asc' | 'desc';
  favorites?: boolean;
  archived?: boolean;
  page?: number;
  limit?: number;
}

export interface ProjectTemplate {
  key: string;
  name: string;
  description: string;
  icon: string;
  color: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  status?: string;
  priority?: string;
  tags?: string[];
  dueDate?: string;
  templateKey?: string;
  color?: string;
  icon?: string;
}

export const projectsService = {
  templates: () => api.get<ProjectTemplate[]>('/projects/templates').then((r) => r.data),

  list: (filters: ProjectFilters = {}) =>
    api
      .get<Paginated<Project>>('/projects', {
        params: Object.fromEntries(
          Object.entries(filters).filter(([, v]) => v !== undefined && v !== '' && v !== false),
        ),
      })
      .then((r) => r.data),

  get: (id: string) => api.get<Project>(`/projects/${id}`).then((r) => r.data),

  create: (input: CreateProjectInput) =>
    api.post<Project>('/projects', input).then((r) => r.data),

  update: (id: string, input: Partial<CreateProjectInput>) =>
    api.patch<Project>(`/projects/${id}`, input).then((r) => r.data),

  remove: (id: string) => api.delete(`/projects/${id}`).then((r) => r.data),

  archive: (id: string) => api.post<Project>(`/projects/${id}/archive`).then((r) => r.data),

  restore: (id: string) => api.post<Project>(`/projects/${id}/restore`).then((r) => r.data),

  favorite: (id: string, favorite: boolean) =>
    favorite
      ? api.post(`/projects/${id}/favorite`).then((r) => r.data)
      : api.delete(`/projects/${id}/favorite`).then((r) => r.data),

  members: (id: string) => api.get<ProjectMember[]>(`/projects/${id}/members`).then((r) => r.data),

  updateMemberRole: (id: string, userId: string, role: ProjectRole) =>
    api.patch<ProjectMember>(`/projects/${id}/members/${userId}`, { role }).then((r) => r.data),

  removeMember: (id: string, userId: string) =>
    api.delete(`/projects/${id}/members/${userId}`).then((r) => r.data),

  invite: (id: string, email: string, role: string) =>
    api.post<Invitation>(`/projects/${id}/invitations`, { email, role }).then((r) => r.data),

  invitations: (id: string) =>
    api.get<Invitation[]>(`/projects/${id}/invitations`).then((r) => r.data),

  revokeInvitation: (id: string, invitationId: string) =>
    api.delete(`/projects/${id}/invitations/${invitationId}`).then((r) => r.data),

  myInvitations: () => api.get<Invitation[]>('/invitations/mine').then((r) => r.data),

  invitationByToken: (token: string) =>
    api.get<Invitation>(`/invitations/${token}`).then((r) => r.data),

  acceptInvitation: (token: string) =>
    api.post<{ projectId: string; slug: string }>(`/invitations/${token}/accept`).then((r) => r.data),

  declineInvitation: (token: string) =>
    api.post(`/invitations/${token}/decline`).then((r) => r.data),

  labels: (id: string) => api.get<Label[]>(`/projects/${id}/labels`).then((r) => r.data),

  createLabel: (id: string, name: string, color: string) =>
    api.post<Label>(`/projects/${id}/labels`, { name, color }).then((r) => r.data),

  deleteLabel: (id: string, labelId: string) =>
    api.delete(`/projects/${id}/labels/${labelId}`).then((r) => r.data),

  activity: (id: string, page = 1) =>
    api
      .get<Paginated<ActivityEvent>>(`/projects/${id}/activity`, { params: { page, limit: 20 } })
      .then((r) => r.data),
};
