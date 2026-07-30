'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Github, GitFork, Lock, Search, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { RepoDetail } from '@/features/github/repo-detail';
import { githubService } from '@/services/misc.service';
import { API_URL } from '@/lib/api';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';

export default function GithubPage() {
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<{ owner: string; name: string } | null>(null);

  const status = useQuery({ queryKey: ['gh-status'], queryFn: githubService.status });
  const repos = useQuery({
    queryKey: ['gh-repos'],
    queryFn: () => githubService.repos(),
    enabled: Boolean(status.data?.connected),
  });

  if (status.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (!status.data?.connected) {
    return (
      <div className="mx-auto max-w-6xl">
        <PageHeader title="GitHub" description="Repositories, commits, pull requests and issues" />
        <div className="mt-8">
          <EmptyState
            icon={Github}
            title="Connect your GitHub account"
            description="Sign in with GitHub to browse your repositories and link them to projects. We request repo scope to read commits, PRs and issues."
            action={
              <Button asChild>
                <a href={`${API_URL}/api/v1/auth/github`}>
                  <Github className="h-4 w-4" /> Connect GitHub
                </a>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const filtered = (repos.data ?? []).filter((repo) =>
    repo.fullName.toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="GitHub"
        description={`Connected as @${status.data.username}`}
      />

      {selected ? (
        <div className="space-y-4">
          <Button variant="outline" size="sm" onClick={() => setSelected(null)}>
            ← All repositories
          </Button>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Github className="h-4 w-4" />
            {selected.owner}/{selected.name}
          </h2>
          <RepoDetail owner={selected.owner} repo={selected.name} />
        </div>
      ) : (
        <>
          <div className="relative max-w-xs">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Filter repositories…"
              className="pl-8"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>

          {repos.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-32 rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((repo) => (
                <Card
                  key={repo.githubId}
                  className={cn('cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md')}
                  onClick={() => setSelected({ owner: repo.owner, name: repo.name })}
                >
                  <CardContent className="p-4">
                    <div className="mb-2 flex items-center gap-2">
                      <Github className="h-4 w-4 shrink-0" />
                      <span className="truncate text-sm font-semibold">{repo.name}</span>
                      {repo.isPrivate && <Lock className="h-3 w-3 shrink-0 text-muted-foreground" />}
                    </div>
                    <p className="mb-3 line-clamp-2 min-h-8 text-xs text-muted-foreground">
                      {repo.description ?? 'No description'}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      {repo.language && (
                        <span className="flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-primary" />
                          {repo.language}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Star className="h-3 w-3" /> {repo.stars}
                      </span>
                      <span className="flex items-center gap-1">
                        <GitFork className="h-3 w-3" /> {repo.forks}
                      </span>
                      <span className="ml-auto">
                        {formatDistanceToNow(new Date(repo.updatedAt), { addSuffix: true })}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
