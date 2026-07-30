import { api } from '@/lib/api';
import type {
  AiCapability,
  AiResult,
  AnalyticsOverview,
  AppNotification,
  ActivityEvent,
  ChatRead,
  Comment,
  CommitActivity,
  CurrentUser,
  FileAttachment,
  GithubCommit,
  GithubIssue,
  GithubPull,
  GithubRepoInfo,
  GithubRepository,
  Message,
  Paginated,
  UserSummary,
  SearchResults,
} from '@/types';

export const commentsService = {
  list: (taskId: string) => api.get<Comment[]>(`/tasks/${taskId}/comments`).then((r) => r.data),
  create: (taskId: string, body: string, mentions: string[] = [], parentId?: string) =>
    api.post<Comment>(`/tasks/${taskId}/comments`, { body, mentions, parentId }).then((r) => r.data),
  update: (id: string, body: string) =>
    api.patch<Comment>(`/comments/${id}`, { body }).then((r) => r.data),
  remove: (id: string) => api.delete(`/comments/${id}`).then((r) => r.data),
};

export const notificationsService = {
  list: (page = 1, unread = false) =>
    api
      .get<Paginated<AppNotification>>('/notifications', {
        params: { page, limit: 20, ...(unread ? { unread: 'true' } : {}) },
      })
      .then((r) => r.data),
  unreadCount: () => api.get<{ count: number }>('/notifications/unread-count').then((r) => r.data),
  markRead: (id: string) => api.patch(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => api.patch('/notifications/read-all').then((r) => r.data),
  remove: (id: string) => api.delete(`/notifications/${id}`).then((r) => r.data),
};

export const chatService = {
  history: (projectId: string, cursor?: string) =>
    api
      .get<{ items: Message[]; nextCursor: string | null; reads: ChatRead[] }>(
        `/projects/${projectId}/messages`,
        { params: cursor ? { cursor } : {} },
      )
      .then((r) => r.data),
  send: (projectId: string, body: string, imageUrl?: string) =>
    api.post<Message>(`/projects/${projectId}/messages`, { body, imageUrl }).then((r) => r.data),
  markRead: (projectId: string) =>
    api.post<ChatRead>(`/projects/${projectId}/messages/read`).then((r) => r.data),
  react: (messageId: string, emoji: string) =>
    api.post(`/messages/${messageId}/reactions`, { emoji }).then((r) => r.data),
  remove: (messageId: string) => api.delete(`/messages/${messageId}`).then((r) => r.data),
};

export const filesService = {
  upload: (file: File, options: { projectId?: string; taskId?: string } = {}) => {
    const form = new FormData();
    form.append('file', file);
    return api
      .post<FileAttachment>('/files/upload', form, {
        params: options,
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  listForProject: (projectId: string, page = 1) =>
    api
      .get<Paginated<FileAttachment>>(`/files/project/${projectId}`, { params: { page, limit: 30 } })
      .then((r) => r.data),
  remove: (id: string) => api.delete(`/files/${id}`).then((r) => r.data),
};

export const aiService = {
  status: () => api.get<{ provider: string; configured: boolean }>('/ai/status').then((r) => r.data),
  generate: (input: {
    type: AiCapability;
    projectId?: string;
    input?: string;
    apply?: boolean;
  }) => api.post<AiResult>('/ai/generate', input).then((r) => r.data),
};

export const githubService = {
  status: () =>
    api.get<{ connected: boolean; username: string | null }>('/github/status').then((r) => r.data),
  repos: (page = 1) =>
    api.get<GithubRepoInfo[]>('/github/repos', { params: { page } }).then((r) => r.data),
  connected: (projectId: string) =>
    api.get<GithubRepository[]>(`/github/projects/${projectId}/repos`).then((r) => r.data),
  connect: (projectId: string, owner: string, name: string) =>
    api
      .post<GithubRepository>(`/github/projects/${projectId}/repos`, { owner, name })
      .then((r) => r.data),
  disconnect: (projectId: string, repoId: string) =>
    api.delete(`/github/projects/${projectId}/repos/${repoId}`).then((r) => r.data),
  commits: (owner: string, repo: string, page = 1) =>
    api
      .get<GithubCommit[]>(`/github/repos/${owner}/${repo}/commits`, { params: { page } })
      .then((r) => r.data),
  pulls: (owner: string, repo: string, state = 'open') =>
    api
      .get<GithubPull[]>(`/github/repos/${owner}/${repo}/pulls`, { params: { state } })
      .then((r) => r.data),
  issues: (owner: string, repo: string, state = 'open') =>
    api
      .get<GithubIssue[]>(`/github/repos/${owner}/${repo}/issues`, { params: { state } })
      .then((r) => r.data),
  activity: (owner: string, repo: string) =>
    api.get<CommitActivity>(`/github/repos/${owner}/${repo}/activity`).then((r) => r.data),
};

export const analyticsService = {
  overview: (projectId?: string) =>
    api
      .get<AnalyticsOverview>('/analytics/overview', {
        params: projectId ? { projectId } : {},
      })
      .then((r) => r.data),
};

export const searchService = {
  global: (q: string) => api.get<SearchResults>('/search', { params: { q } }).then((r) => r.data),
};

export const usersService = {
  updateProfile: (input: { name?: string; username?: string; bio?: string }) =>
    api.patch<CurrentUser>('/users/me', input).then((r) => r.data),
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api
      .post<CurrentUser>('/users/me/avatar', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
  myActivity: (page = 1) =>
    api
      .get<Paginated<ActivityEvent>>('/users/me/activity', { params: { page, limit: 20 } })
      .then((r) => r.data),
  deleteAccount: (password?: string) =>
    api.delete('/users/me', { data: password ? { password } : {} }).then((r) => r.data),
};

export const adminService = {
  stats: () =>
    api
      .get<{
        users: number;
        activeUsers: number;
        newUsers30d: number;
        projects: number;
        tasks: number;
        completedTasks: number;
        aiGenerations: number;
        signups: Array<{ date: string; count: number }>;
      }>('/admin/stats')
      .then((r) => r.data),
  users: (page = 1, search = '') =>
    api
      .get<Paginated<UserSummary & { role: string; isActive: boolean; emailVerified: boolean; createdAt: string; lastSeenAt: string | null; _count: { ownedProjects: number; memberships: number } }>>(
        '/admin/users',
        { params: { page, limit: 20, ...(search ? { search } : {}) } },
      )
      .then((r) => r.data),
  updateUser: (id: string, input: { role?: string; isActive?: boolean }) =>
    api.patch(`/admin/users/${id}`, input).then((r) => r.data),
  deleteUser: (id: string) => api.delete(`/admin/users/${id}`).then((r) => r.data),
  projects: (page = 1, search = '') =>
    api
      .get<Paginated<{ id: string; name: string; slug: string; isArchived: boolean; createdAt: string; owner: { id: string; name: string; email: string }; _count: { tasks: number; members: number } }>>(
        '/admin/projects',
        { params: { page, limit: 20, ...(search ? { search } : {}) } },
      )
      .then((r) => r.data),
  deleteProject: (id: string) => api.delete(`/admin/projects/${id}`).then((r) => r.data),
  logs: (page = 1) =>
    api
      .get<Paginated<ActivityEvent & { user: UserSummary & { email: string } }>>('/admin/logs', {
        params: { page, limit: 30 },
      })
      .then((r) => r.data),
};
