'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Github, Link2, Lock, Search, Star, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import { RepoDetail } from './repo-detail';
import { githubService } from '@/services/misc.service';
import { apiErrorMessage } from '@/lib/api';

interface ProjectReposPanelProps {
  projectId: string;
  canEdit: boolean;
}

export function ProjectReposPanel({ projectId, canEdit }: ProjectReposPanelProps) {
  const queryClient = useQueryClient();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<{ owner: string; name: string } | null>(null);

  const status = useQuery({ queryKey: ['gh-status'], queryFn: githubService.status });
  const connected = useQuery({
    queryKey: ['gh-connected', projectId],
    queryFn: () => githubService.connected(projectId),
  });
  const available = useQuery({
    queryKey: ['gh-repos'],
    queryFn: () => githubService.repos(),
    enabled: pickerOpen && Boolean(status.data?.connected),
  });

  const connect = useMutation({
    mutationFn: ({ owner, name }: { owner: string; name: string }) =>
      githubService.connect(projectId, owner, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gh-connected', projectId] });
      setPickerOpen(false);
      toast.success('Repository connected');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const disconnect = useMutation({
    mutationFn: (repoId: string) => githubService.disconnect(projectId, repoId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gh-connected', projectId] });
      setSelected(null);
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  if (status.data && !status.data.connected) {
    return (
      <EmptyState
        icon={Github}
        title="GitHub is not connected"
        description="Sign in with GitHub to link repositories, browse commits, pull requests and issues."
        action={
          <Button asChild>
            <Link href="/github">Connect GitHub</Link>
          </Button>
        }
      />
    );
  }

  const repos = connected.data ?? [];
  const active = selected ?? (repos[0] ? { owner: repos[0].owner, name: repos[0].name } : null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {connected.isLoading ? (
          <Skeleton className="h-9 w-64" />
        ) : (
          repos.map((repo) => (
            <div key={repo.id} className="flex items-center overflow-hidden rounded-lg border bg-card">
              <button
                onClick={() => setSelected({ owner: repo.owner, name: repo.name })}
                className={`flex items-center gap-2 px-3 py-2 text-sm transition-colors hover:bg-accent ${
                  active?.name === repo.name && active?.owner === repo.owner ? 'bg-accent font-medium' : ''
                }`}
              >
                <Github className="h-3.5 w-3.5" />
                {repo.fullName}
                {repo.isPrivate && <Lock className="h-3 w-3 text-muted-foreground" />}
              </button>
              {canEdit && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="mr-1"
                  aria-label="Disconnect repository"
                  onClick={() => disconnect.mutate(repo.id)}
                >
                  <Unlink className="h-3 w-3 text-muted-foreground" />
                </Button>
              )}
            </div>
          ))
        )}
        {canEdit && (
          <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
            <Link2 className="h-3.5 w-3.5" /> Connect repository
          </Button>
        )}
      </div>

      {repos.length === 0 && !connected.isLoading ? (
        <EmptyState
          icon={Github}
          title="No repositories connected"
          description="Connect a repository to see commits, pull requests and issues alongside your board."
        />
      ) : active ? (
        <RepoDetail owner={active.owner} repo={active.name} />
      ) : null}

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect a repository</DialogTitle>
            <DialogDescription>
              Repositories from your GitHub account ({status.data?.username}).
            </DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Filter repositories…"
              className="pl-8"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
          <div className="max-h-72 space-y-1 overflow-y-auto scrollbar-thin">
            {available.isLoading ? (
              Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)
            ) : (
              (available.data ?? [])
                .filter((repo) => repo.fullName.toLowerCase().includes(filter.toLowerCase()))
                .map((repo) => (
                  <button
                    key={repo.githubId}
                    className="flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition-colors hover:bg-accent"
                    onClick={() => connect.mutate({ owner: repo.owner, name: repo.name })}
                    disabled={connect.isPending}
                  >
                    <Github className="h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {repo.fullName}
                        {repo.isPrivate && <Lock className="ml-1 inline h-3 w-3 text-muted-foreground" />}
                      </p>
                      {repo.description && (
                        <p className="truncate text-xs text-muted-foreground">{repo.description}</p>
                      )}
                    </div>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Star className="h-3 w-3" /> {repo.stars}
                    </span>
                  </button>
                ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
