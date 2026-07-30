'use client';

import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { CircleDot, GitCommitHorizontal, GitPullRequest, MessageSquare } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ContributionGraph } from './contribution-graph';
import { githubService } from '@/services/misc.service';

interface RepoDetailProps {
  owner: string;
  repo: string;
}

/** Commits, PRs, issues and contribution graph for one repository. */
export function RepoDetail({ owner, repo }: RepoDetailProps) {
  const commits = useQuery({
    queryKey: ['gh-commits', owner, repo],
    queryFn: () => githubService.commits(owner, repo),
  });
  const pulls = useQuery({
    queryKey: ['gh-pulls', owner, repo],
    queryFn: () => githubService.pulls(owner, repo, 'all'),
  });
  const issues = useQuery({
    queryKey: ['gh-issues', owner, repo],
    queryFn: () => githubService.issues(owner, repo, 'all'),
  });
  const activity = useQuery({
    queryKey: ['gh-activity', owner, repo],
    queryFn: () => githubService.activity(owner, repo),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Contribution activity</CardTitle>
        </CardHeader>
        <CardContent>
          {activity.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : activity.data ? (
            <ContributionGraph activity={activity.data} />
          ) : (
            <p className="text-sm text-muted-foreground">Could not load activity.</p>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="commits">
        <TabsList>
          <TabsTrigger value="commits">
            <GitCommitHorizontal className="h-3.5 w-3.5" /> Commits
          </TabsTrigger>
          <TabsTrigger value="pulls">
            <GitPullRequest className="h-3.5 w-3.5" /> Pull requests
          </TabsTrigger>
          <TabsTrigger value="issues">
            <CircleDot className="h-3.5 w-3.5" /> Issues
          </TabsTrigger>
        </TabsList>

        <TabsContent value="commits" className="space-y-1.5">
          {commits.isLoading ? (
            <ListSkeleton />
          ) : (
            (commits.data ?? []).map((commit) => (
              <a
                key={commit.sha}
                href={commit.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-accent"
              >
                <Avatar className="h-6 w-6">
                  {commit.authorAvatar && <AvatarImage src={commit.authorAvatar} alt={commit.authorName} />}
                  <AvatarFallback>{commit.authorName.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{commit.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {commit.authorName} ·{' '}
                    {formatDistanceToNow(new Date(commit.date), { addSuffix: true })}
                  </p>
                </div>
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{commit.shortSha}</code>
              </a>
            ))
          )}
        </TabsContent>

        <TabsContent value="pulls" className="space-y-1.5">
          {pulls.isLoading ? (
            <ListSkeleton />
          ) : (pulls.data ?? []).length === 0 ? (
            <EmptyRow label="No pull requests" />
          ) : (
            (pulls.data ?? []).map((pull) => (
              <a
                key={pull.number}
                href={pull.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-accent"
              >
                <GitPullRequest
                  className={`h-4 w-4 shrink-0 ${
                    pull.state === 'merged'
                      ? 'text-violet-500'
                      : pull.state === 'open'
                        ? 'text-emerald-500'
                        : 'text-red-500'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {pull.title}
                    {pull.draft && <span className="ml-1.5 text-xs text-muted-foreground">(draft)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    #{pull.number} · {pull.author} · {pull.sourceBranch} → {pull.targetBranch}
                  </p>
                </div>
                <Badge variant={pull.state === 'open' ? 'success' : 'secondary'}>{pull.state}</Badge>
              </a>
            ))
          )}
        </TabsContent>

        <TabsContent value="issues" className="space-y-1.5">
          {issues.isLoading ? (
            <ListSkeleton />
          ) : (issues.data ?? []).length === 0 ? (
            <EmptyRow label="No issues" />
          ) : (
            (issues.data ?? []).map((issue) => (
              <a
                key={issue.number}
                href={issue.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-accent"
              >
                <CircleDot
                  className={`h-4 w-4 shrink-0 ${issue.state === 'open' ? 'text-emerald-500' : 'text-violet-500'}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{issue.title}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    #{issue.number} · {issue.author}
                    {issue.labels.slice(0, 3).map((label) => (
                      <span
                        key={label.name}
                        className="rounded px-1 py-px text-[10px] font-medium"
                        style={{ color: label.color, backgroundColor: `${label.color}22` }}
                      >
                        {label.name}
                      </span>
                    ))}
                  </div>
                </div>
                {issue.comments > 0 && (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <MessageSquare className="h-3 w-3" /> {issue.comments}
                  </span>
                )}
              </a>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-1.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-lg" />
      ))}
    </div>
  );
}

function EmptyRow({ label }: { label: string }) {
  return (
    <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
      {label}
    </p>
  );
}
