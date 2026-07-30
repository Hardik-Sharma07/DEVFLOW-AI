'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow } from 'date-fns';
import { Bot, CheckSquare, FolderKanban, Search, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/shared/page-header';
import { UserAvatar } from '@/components/shared/user-avatar';
import { SignupsChart } from '@/features/analytics/charts';
import { adminService } from '@/services/misc.service';
import { apiErrorMessage } from '@/lib/api';
import { useDebounce } from '@/hooks/use-debounce';
import { useAuthStore } from '@/store/auth-store';

export default function AdminPage() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    if (user && user.role !== 'ADMIN') router.replace('/dashboard');
  }, [user, router]);

  if (user && user.role !== 'ADMIN') return null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Admin panel" description="Platform management, roles, permissions and logs" />
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-4">
          <AdminOverview />
        </TabsContent>
        <TabsContent value="users" className="mt-4">
          <AdminUsers />
        </TabsContent>
        <TabsContent value="projects" className="mt-4">
          <AdminProjects />
        </TabsContent>
        <TabsContent value="logs" className="mt-4">
          <AdminLogs />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AdminOverview() {
  const stats = useQuery({ queryKey: ['admin', 'stats'], queryFn: adminService.stats });

  if (stats.isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }
  const data = stats.data;
  if (!data) return null;

  const cards = [
    { label: 'Total users', value: data.users, sub: `${data.activeUsers} active in 30d`, icon: Users },
    { label: 'Projects', value: data.projects, sub: `${data.newUsers30d} new users in 30d`, icon: FolderKanban },
    { label: 'Tasks', value: data.tasks, sub: `${data.completedTasks} completed`, icon: CheckSquare },
    { label: 'AI generations', value: data.aiGenerations, sub: 'all time', icon: Bot },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardContent className="flex items-center gap-3 p-4">
              <card.icon className="h-5 w-5 text-primary" />
              <div>
                <p className="text-xl font-semibold leading-none">{card.value.toLocaleString()}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {card.label} · {card.sub}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Signups — last 14 days</CardTitle>
        </CardHeader>
        <CardContent>
          <SignupsChart data={data.signups} />
        </CardContent>
      </Card>
    </div>
  );
}

function AdminUsers() {
  const queryClient = useQueryClient();
  const me = useAuthStore((state) => state.user);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  const users = useQuery({
    queryKey: ['admin', 'users', debouncedSearch, page],
    queryFn: () => adminService.users(page, debouncedSearch),
    placeholderData: keepPreviousData,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: { role?: string; isActive?: boolean } }) =>
      adminService.updateUser(id, input),
    onSuccess: invalidate,
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminService.deleteUser(id),
    onSuccess: () => {
      invalidate();
      toast.success('User deleted');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  return (
    <div className="space-y-4">
      <div className="relative max-w-xs">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search users…"
          className="pl-8"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>

      <div className="overflow-hidden rounded-xl border">
        {users.isLoading ? (
          <div className="space-y-1 p-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : (
          users.data?.items.map((account, index) => (
            <div
              key={account.id}
              className={`flex items-center gap-3 bg-card px-4 py-3 ${index > 0 ? 'border-t' : ''}`}
            >
              <UserAvatar user={account} className="h-8 w-8" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {account.name}
                  {account.id === me?.id && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {account.email} · joined {format(new Date(account.createdAt), 'MMM d, yyyy')} ·{' '}
                  {account._count.memberships} projects
                </p>
              </div>
              {!account.emailVerified && <Badge variant="secondary">unverified</Badge>}
              <Select
                value={account.role}
                onValueChange={(role) => update.mutate({ id: account.id, input: { role } })}
                disabled={account.id === me?.id}
              >
                <SelectTrigger className="h-7 w-24 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="USER">User</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex items-center gap-1.5">
                <Switch
                  checked={account.isActive}
                  disabled={account.id === me?.id}
                  onCheckedChange={(isActive) => update.mutate({ id: account.id, input: { isActive } })}
                  aria-label="Active status"
                />
                <span className="w-12 text-xs text-muted-foreground">
                  {account.isActive ? 'active' : 'disabled'}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete user"
                disabled={account.id === me?.id}
                onClick={() => {
                  if (window.confirm(`Delete ${account.email} and all their data?`)) {
                    remove.mutate(account.id);
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            </div>
          ))
        )}
      </div>

      <Pagination
        page={page}
        pages={users.data?.meta.pages ?? 1}
        onChange={setPage}
      />
    </div>
  );
}

function AdminProjects() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  const projects = useQuery({
    queryKey: ['admin', 'projects', debouncedSearch, page],
    queryFn: () => adminService.projects(page, debouncedSearch),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminService.deleteProject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'projects'] });
      toast.success('Project deleted');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  return (
    <div className="space-y-4">
      <div className="relative max-w-xs">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search projects…"
          className="pl-8"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>

      <div className="overflow-hidden rounded-xl border">
        {projects.isLoading ? (
          <div className="space-y-1 p-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : (
          projects.data?.items.map((project, index) => (
            <div
              key={project.id}
              className={`flex items-center gap-3 bg-card px-4 py-3 ${index > 0 ? 'border-t' : ''}`}
            >
              <FolderKanban className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{project.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  Owner: {project.owner.name} ({project.owner.email}) · {project._count.tasks} tasks ·{' '}
                  {project._count.members} members
                </p>
              </div>
              {project.isArchived && <Badge variant="secondary">archived</Badge>}
              <span className="text-xs text-muted-foreground">
                {format(new Date(project.createdAt), 'MMM d, yyyy')}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete project"
                onClick={() => {
                  if (window.confirm(`Delete "${project.name}" permanently?`)) {
                    remove.mutate(project.id);
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            </div>
          ))
        )}
      </div>

      <Pagination page={page} pages={projects.data?.meta.pages ?? 1} onChange={setPage} />
    </div>
  );
}

function AdminLogs() {
  const [page, setPage] = useState(1);
  const logs = useQuery({
    queryKey: ['admin', 'logs', page],
    queryFn: () => adminService.logs(page),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border">
        {logs.isLoading ? (
          <div className="space-y-1 p-2">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : (
          logs.data?.items.map((log, index) => (
            <div
              key={log.id}
              className={`flex items-center gap-3 bg-card px-4 py-2.5 text-sm ${index > 0 ? 'border-t' : ''}`}
            >
              <UserAvatar user={log.user} className="h-6 w-6" />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{log.user.name}</span>{' '}
                <span className="text-muted-foreground">
                  {String(log.action).toLowerCase().replace(/_/g, ' ')}
                  {log.project ? ` · ${log.project.name}` : ''}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
              </span>
            </div>
          ))
        )}
      </div>
      <Pagination page={page} pages={logs.data?.meta.pages ?? 1} onChange={setPage} />
    </div>
  );
}

function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </Button>
      <span className="text-sm text-muted-foreground">
        Page {page} of {pages}
      </span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </Button>
    </div>
  );
}
