'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDownUp, FolderKanban, Plus, Search, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { ProjectCard } from '@/features/projects/project-card';
import { CreateProjectDialog } from '@/features/projects/create-project-dialog';
import { projectsService } from '@/services/projects.service';
import { useDebounce } from '@/hooks/use-debounce';
import { PRIORITIES, PROJECT_STATUSES } from '@/lib/constants';
import { cn } from '@/lib/utils';

const ALL = 'ALL';

function ProjectsContent() {
  const searchParams = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(ALL);
  const [priority, setPriority] = useState(ALL);
  const [sort, setSort] = useState('updatedAt');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search);

  useEffect(() => {
    if (searchParams.get('new')) setCreateOpen(true);
  }, [searchParams]);

  const projects = useQuery({
    queryKey: ['projects', { debouncedSearch, status, priority, sort, favoritesOnly, archived, page }],
    queryFn: () =>
      projectsService.list({
        search: debouncedSearch || undefined,
        status: status === ALL ? undefined : status,
        priority: priority === ALL ? undefined : priority,
        sort,
        favorites: favoritesOnly || undefined,
        archived: archived || undefined,
        page,
        limit: 12,
      }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Projects"
        description="Everything you and your teams are shipping"
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New project
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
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
        <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {PROJECT_STATUSES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={priority} onValueChange={(value) => { setPriority(value); setPage(1); }}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All priorities</SelectItem>
            {PRIORITIES.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="w-36">
            <ArrowDownUp className="mr-1 h-3.5 w-3.5" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="updatedAt">Last updated</SelectItem>
            <SelectItem value="createdAt">Newest</SelectItem>
            <SelectItem value="name">Name</SelectItem>
            <SelectItem value="dueDate">Deadline</SelectItem>
            <SelectItem value="priority">Priority</SelectItem>
          </SelectContent>
        </Select>
        <Button
          variant={favoritesOnly ? 'secondary' : 'outline'}
          size="sm"
          className="h-9"
          onClick={() => { setFavoritesOnly(!favoritesOnly); setPage(1); }}
        >
          <Star className={cn('h-3.5 w-3.5', favoritesOnly && 'fill-amber-400 text-amber-400')} />
          Favorites
        </Button>
        <Button
          variant={archived ? 'secondary' : 'outline'}
          size="sm"
          className="h-9"
          onClick={() => { setArchived(!archived); setPage(1); }}
        >
          Archived
        </Button>
      </div>

      {/* Grid */}
      {projects.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-52 rounded-xl" />
          ))}
        </div>
      ) : projects.data?.items.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={debouncedSearch ? 'No projects match your search' : 'No projects yet'}
          description={
            debouncedSearch
              ? 'Try different keywords or clear the filters.'
              : 'Create your first project to start organizing work.'
          }
          action={
            !debouncedSearch && (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" /> New project
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.data?.items.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
          {(projects.data?.meta.pages ?? 1) > 1 && (
            <div className="flex items-center justify-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {projects.data?.meta.pages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= (projects.data?.meta.pages ?? 1)}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}

      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense>
      <ProjectsContent />
    </Suspense>
  );
}
