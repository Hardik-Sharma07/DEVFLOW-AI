// Shared domain types mirroring the API's Prisma models & response shapes.

export type UserRole = 'USER' | 'ADMIN';
export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type ProjectRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED';
export type NotificationType =
  | 'TASK_ASSIGNED'
  | 'TASK_UPDATED'
  | 'COMMENT_ADDED'
  | 'MENTION'
  | 'DEADLINE_SOON'
  | 'PROJECT_INVITE'
  | 'MEMBER_JOINED'
  | 'AI_COMPLETED'
  | 'SYSTEM';

export interface UserSummary {
  id: string;
  name: string;
  avatarUrl: string | null;
  email?: string;
  username?: string | null;
  lastSeenAt?: string | null;
}

export interface CurrentUser extends UserSummary {
  email: string;
  bio: string | null;
  role: UserRole;
  emailVerified: boolean;
  createdAt: string;
  hasPassword: boolean;
  accounts: Array<{ provider: 'GOOGLE' | 'GITHUB'; username: string | null }>;
  _count: { memberships: number; assignedTasks: number; notifications: number };
}

export interface Label {
  id: string;
  name: string;
  color: string;
  projectId: string;
}

export interface Sprint {
  id: string;
  name: string;
  goal: string | null;
  startDate: string;
  endDate: string;
  projectId: string;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  role: ProjectRole;
  joinedAt: string;
  user: UserSummary;
}

export interface GithubRepository {
  id: string;
  projectId: string;
  githubId: number;
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  url: string;
  isPrivate: boolean;
  defaultBranch: string;
  language: string | null;
  stars: number;
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status: ProjectStatus;
  priority: Priority;
  tags: string[];
  icon: string;
  color: string;
  dueDate: string | null;
  isArchived: boolean;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  owner: UserSummary;
  members: ProjectMember[];
  labels?: Label[];
  sprints?: Sprint[];
  repositories?: GithubRepository[];
  isFavorite: boolean;
  completedTasks?: number;
  _count: { tasks: number; members?: number; files?: number; messages?: number };
}

export interface SubtaskSummary {
  id: string;
  title: string;
  status: TaskStatus;
}

export interface FileAttachment {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  size: number;
  resourceType: string;
  createdAt: string;
  uploader?: UserSummary;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  position: number;
  dueDate: string | null;
  estimate: number | null;
  completedAt: string | null;
  projectId: string;
  creatorId: string;
  assigneeId: string | null;
  parentId: string | null;
  sprintId: string | null;
  createdAt: string;
  updatedAt: string;
  assignee: UserSummary | null;
  creator: UserSummary;
  labels: Array<{ label: Label }>;
  subtasks: SubtaskSummary[];
  _count: { comments: number; subtasks: number; attachments: number };
  project?: { id: string; name: string; slug: string; color: string; icon: string };
}

export interface TaskDetail extends Task {
  attachments: FileAttachment[];
  sprint: Sprint | null;
  parent: { id: string; title: string } | null;
  activity: ActivityEvent[];
}

export type BoardColumns = Record<TaskStatus, Task[]>;

export interface Comment {
  id: string;
  body: string;
  taskId: string;
  authorId: string;
  parentId: string | null;
  mentions: string[];
  createdAt: string;
  updatedAt: string;
  author: UserSummary;
  replies?: Comment[];
}

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  data: Record<string, unknown> | null;
  read: boolean;
  createdAt: string;
  actor: UserSummary | null;
}

export interface ActivityEvent {
  id: string;
  action: string;
  data: Record<string, unknown> | null;
  createdAt: string;
  user: UserSummary;
  project?: { id: string; name: string; slug: string } | null;
}

export interface Message {
  id: string;
  body: string;
  imageUrl: string | null;
  projectId: string;
  authorId: string;
  createdAt: string;
  author: UserSummary;
  reactions: Array<{ messageId: string; userId: string; emoji: string }>;
}

export interface ChatRead {
  projectId: string;
  userId: string;
  lastReadAt: string;
  user?: UserSummary;
}

export interface Invitation {
  id: string;
  email: string;
  role: ProjectRole;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
  token?: string;
  createdAt: string;
  expiresAt: string;
  project?: {
    id: string;
    name: string;
    slug: string;
    icon: string;
    color: string;
    description?: string | null;
  };
  invitedBy?: UserSummary;
}

export interface Paginated<T> {
  items: T[];
  meta: { total: number; page: number; limit: number; pages: number };
}

export interface AnalyticsOverview {
  totals: {
    completed: number;
    pending: number;
    overdue: number;
    inProgress: number;
    inReview: number;
  };
  weeklyActivity: Array<{ date: string; created: number; completed: number }>;
  monthlyActivity: Array<{ date: string; created: number; completed: number }>;
  burndown: Array<{ date: string; remaining: number }>;
  velocity: Array<{ week: string; completed: number }>;
  teamProductivity: Array<{ user: UserSummary; completed: number }>;
  projectCompletion: Array<{
    id: string;
    name: string;
    color: string;
    total: number;
    completed: number;
    percent: number;
  }>;
  insights: string[];
}

export interface SearchResults {
  projects: Array<Pick<Project, 'id' | 'name' | 'slug' | 'icon' | 'color' | 'isArchived'>>;
  tasks: Array<{
    id: string;
    title: string;
    status: TaskStatus;
    priority: Priority;
    project: { id: string; name: string; color: string };
  }>;
  comments: Array<{
    id: string;
    body: string;
    createdAt: string;
    author: UserSummary;
    task: { id: string; title: string; projectId: string };
  }>;
  users: UserSummary[];
}

export type AiCapability =
  | 'plan'
  | 'sprint'
  | 'readme'
  | 'documentation'
  | 'changelog'
  | 'summary'
  | 'meeting_notes'
  | 'priorities'
  | 'estimate'
  | 'delays'
  | 'question'
  | 'test_cases'
  | 'commit_message'
  | 'release_notes';

export interface AiResult {
  type: AiCapability;
  content: string;
  applied: unknown;
  provider: string;
}

export interface GithubRepoInfo {
  githubId: number;
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  url: string;
  isPrivate: boolean;
  language: string | null;
  stars: number;
  openIssues: number;
  forks: number;
  updatedAt: string;
}

export interface GithubCommit {
  sha: string;
  shortSha: string;
  message: string;
  url: string;
  authorName: string;
  authorAvatar: string | null;
  date: string;
}

export interface GithubPull {
  number: number;
  title: string;
  state: string;
  draft: boolean;
  url: string;
  author: string;
  authorAvatar: string;
  createdAt: string;
  sourceBranch: string;
  targetBranch: string;
}

export interface GithubIssue {
  number: number;
  title: string;
  state: string;
  url: string;
  author: string;
  authorAvatar: string;
  labels: Array<{ name: string; color: string }>;
  comments: number;
  createdAt: string;
}

export interface CommitActivity {
  computing: boolean;
  weeks: Array<{ weekStart: string; total: number; days: number[] }>;
}
