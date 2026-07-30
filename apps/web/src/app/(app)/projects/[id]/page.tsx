'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  BarChart3,
  Calendar,
  FileText,
  Github,
  KanbanSquare,
  List,
  MessageSquare,
  Settings,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PriorityBadge, ProjectStatusBadge } from '@/components/shared/meta-badges';
import { UserAvatar } from '@/components/shared/user-avatar';
import { KanbanBoard } from '@/features/kanban/board';
import { TaskDetailSheet } from '@/features/tasks/task-detail-sheet';
import { TaskListView } from '@/features/tasks/task-list-view';
import { ChatPanel } from '@/features/chat/chat-panel';
import { FilesPanel } from '@/features/projects/files-panel';
import { ProjectSettings } from '@/features/projects/project-settings';
import { ProjectReposPanel } from '@/features/github/project-repos-panel';
import { ProjectAnalytics } from '@/features/analytics/project-analytics';
import { projectsService } from '@/services/projects.service';
import { useProjectRoom, useSocketEvent } from '@/hooks/use-socket-event';
import { useAuthStore } from '@/store/auth-store';
import type { UserSummary } from '@/types';

function ProjectDetailContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = useAuthStore((state) => state.user?.id);
  const [onlineUsers, setOnlineUsers] = useState<UserSummary[]>([]);

  const openTaskId = searchParams.get('task');
  const tab = searchParams.get('tab') ?? 'board';

  const project = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectsService.get(id),
  });

  useProjectRoom(id);
  useSocketEvent<{ projectId: string; users: UserSummary[] }>('presence:update', (payload) => {
    if (payload.projectId === id) setOnlineUsers(payload.users);
  });

  const setQuery = (key: string, value: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.replace(`/projects/${id}?${params.toString()}`, { scroll: false });
  };

  if (project.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-96" />
        <Skeleton className="h-9 w-[420px]" />
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (project.isError || !project.data) {
    return (
      <p className="py-20 text-center text-sm text-muted-foreground">
        Project not found or you don&apos;t have access.
      </p>
    );
  }

  const data = project.data;
  const myRole = data.members.find((member) => member.userId === userId)?.role ?? 'VIEWER';
  const canEdit = myRole !== 'VIEWER';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold"
            style={{ backgroundColor: `${data.color}22`, color: data.color }}
          >
            {data.name.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight">{data.name}</h1>
              <ProjectStatusBadge status={data.status} />
              <PriorityBadge priority={data.priority} />
              {data.isArchived && (
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  ARCHIVED
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
              {data.description && <span className="max-w-md truncate">{data.description}</span>}
              {data.dueDate && (
                <span className="flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Due {format(new Date(data.dueDate), 'MMM d, yyyy')}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center">
          <div className="flex -space-x-1.5">
            {data.members.slice(0, 6).map((member) => {
              const online = onlineUsers.some((user) => user.id === member.userId);
              return (
                <span key={member.id} className="relative">
                  <UserAvatar user={member.user} className="h-7 w-7 ring-2 ring-background" />
                  {online && (
                    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-background" />
                  )}
                </span>
              );
            })}
          </div>
          {onlineUsers.length > 0 && (
            <span className="ml-3 text-xs text-muted-foreground">{onlineUsers.length} online</span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={(value) => setQuery('tab', value === 'board' ? null : value)}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="board">
            <KanbanSquare className="h-3.5 w-3.5" /> Board
          </TabsTrigger>
          <TabsTrigger value="list">
            <List className="h-3.5 w-3.5" /> List
          </TabsTrigger>
          <TabsTrigger value="chat">
            <MessageSquare className="h-3.5 w-3.5" /> Chat
          </TabsTrigger>
          <TabsTrigger value="files">
            <FileText className="h-3.5 w-3.5" /> Files
          </TabsTrigger>
          <TabsTrigger value="github">
            <Github className="h-3.5 w-3.5" /> GitHub
          </TabsTrigger>
          <TabsTrigger value="analytics">
            <BarChart3 className="h-3.5 w-3.5" /> Analytics
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings className="h-3.5 w-3.5" /> Settings
          </TabsTrigger>
        </TabsList>

        <TabsContent value="board" className="mt-4">
          <KanbanBoard projectId={id} canEdit={canEdit} onTaskOpen={(taskId) => setQuery('task', taskId)} />
        </TabsContent>
        <TabsContent value="list" className="mt-4">
          <TaskListView project={data} onTaskOpen={(taskId) => setQuery('task', taskId)} />
        </TabsContent>
        <TabsContent value="chat" className="mt-4">
          <ChatPanel projectId={id} onlineUsers={onlineUsers} />
        </TabsContent>
        <TabsContent value="files" className="mt-4">
          <FilesPanel projectId={id} canEdit={canEdit} />
        </TabsContent>
        <TabsContent value="github" className="mt-4">
          <ProjectReposPanel projectId={id} canEdit={myRole === 'OWNER' || myRole === 'ADMIN'} />
        </TabsContent>
        <TabsContent value="analytics" className="mt-4">
          <ProjectAnalytics projectId={id} />
        </TabsContent>
        <TabsContent value="settings" className="mt-4">
          <ProjectSettings project={data} myRole={myRole} />
        </TabsContent>
      </Tabs>

      <TaskDetailSheet
        taskId={openTaskId}
        project={data}
        canEdit={canEdit}
        onClose={() => setQuery('task', null)}
      />
    </div>
  );
}

export default function ProjectDetailPage() {
  return (
    <Suspense>
      <ProjectDetailContent />
    </Suspense>
  );
}
