'use client';

import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Archive, ArchiveRestore, Calendar, MoreHorizontal, Star, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/shared/user-avatar';
import { PriorityBadge, ProjectStatusBadge } from '@/components/shared/meta-badges';
import { projectsService } from '@/services/projects.service';
import { apiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Project } from '@/types';

export function ProjectCard({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['projects'] });

  const favorite = useMutation({
    mutationFn: () => projectsService.favorite(project.id, !project.isFavorite),
    onSuccess: invalidate,
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const archive = useMutation({
    mutationFn: () =>
      project.isArchived ? projectsService.restore(project.id) : projectsService.archive(project.id),
    onSuccess: () => {
      invalidate();
      toast.success(project.isArchived ? 'Project restored' : 'Project archived');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: () => projectsService.remove(project.id),
    onSuccess: () => {
      invalidate();
      toast.success('Project deleted');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const percent =
    project._count.tasks === 0
      ? 0
      : Math.round(((project.completedTasks ?? 0) / project._count.tasks) * 100);

  return (
    <Card className="group relative flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:shadow-md">
      <div className="mb-3 flex items-start justify-between">
        <Link href={`/projects/${project.id}`} className="flex items-center gap-3">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold"
            style={{ backgroundColor: `${project.color}22`, color: project.color }}
          >
            {project.name.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <h3 className="text-sm font-semibold leading-tight group-hover:text-primary">
              {project.name}
            </h3>
            <ProjectStatusBadge status={project.status} className="mt-1" />
          </div>
        </Link>
        <div className="flex items-center">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={project.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            onClick={() => favorite.mutate()}
          >
            <Star
              className={cn(
                'h-4 w-4 text-muted-foreground',
                project.isFavorite && 'fill-amber-400 text-amber-400',
              )}
            />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Project actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => archive.mutate()}>
                {project.isArchived ? (
                  <>
                    <ArchiveRestore /> Restore
                  </>
                ) : (
                  <>
                    <Archive /> Archive
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => {
                  if (window.confirm(`Delete "${project.name}" and all its tasks? This cannot be undone.`)) {
                    remove.mutate();
                  }
                }}
              >
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {project.description && (
        <p className="mb-3 line-clamp-2 text-xs text-muted-foreground">{project.description}</p>
      )}

      {project.tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1">
          {project.tags.slice(0, 3).map((tag) => (
            <Badge key={tag} variant="secondary" className="text-[10px]">
              {tag}
            </Badge>
          ))}
        </div>
      )}

      <div className="mt-auto space-y-3">
        <div className="flex items-center gap-2">
          <Progress value={percent} className="h-1.5 flex-1" />
          <span className="text-[11px] text-muted-foreground">
            {project.completedTasks ?? 0}/{project._count.tasks}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex -space-x-1.5">
            {project.members.slice(0, 4).map((member) => (
              <UserAvatar key={member.id} user={member.user} className="h-6 w-6 ring-2 ring-card" />
            ))}
            {(project._count.members ?? project.members.length) > 4 && (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-[10px] ring-2 ring-card">
                +{(project._count.members ?? 0) - 4}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <PriorityBadge priority={project.priority} />
            {project.dueDate && (
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {format(new Date(project.dueDate), 'MMM d')}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Users className="h-3 w-3" />
              {project._count.members ?? project.members.length}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
