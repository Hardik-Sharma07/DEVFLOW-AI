'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Spinner } from '@/components/shared/spinner';
import { projectsService } from '@/services/projects.service';
import { apiErrorMessage } from '@/lib/api';
import { PRIORITIES } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { projectSchema, type ProjectValues } from '@/lib/validators';

interface CreateProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateProjectDialog({ open, onOpenChange }: CreateProjectDialogProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [templateKey, setTemplateKey] = useState('blank');

  const templates = useQuery({
    queryKey: ['project-templates'],
    queryFn: projectsService.templates,
    enabled: open,
  });

  const form = useForm<ProjectValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: { priority: 'MEDIUM' },
  });

  const create = useMutation({
    mutationFn: (values: ProjectValues) =>
      projectsService.create({
        name: values.name,
        description: values.description || undefined,
        priority: values.priority,
        dueDate: values.dueDate || undefined,
        tags: values.tags
          ? values.tags.split(',').map((tag) => tag.trim()).filter(Boolean)
          : undefined,
        templateKey,
      }),
    onSuccess: (project) => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      onOpenChange(false);
      form.reset();
      toast.success(`Project "${project.name}" created`);
      router.push(`/projects/${project.id}`);
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a project</DialogTitle>
          <DialogDescription>Start blank or from a template with labels and starter tasks.</DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          {/* Template picker */}
          <div className="grid grid-cols-2 gap-2">
            {(templates.data ?? []).map((template) => (
              <button
                key={template.key}
                type="button"
                onClick={() => setTemplateKey(template.key)}
                className={cn(
                  'rounded-lg border p-3 text-left transition-colors hover:bg-accent',
                  templateKey === template.key && 'border-primary bg-primary/5',
                )}
              >
                <span
                  className="mb-2 inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold"
                  style={{ backgroundColor: `${template.color}22`, color: template.color }}
                >
                  {template.name.slice(0, 1)}
                </span>
                <p className="text-sm font-medium">{template.name}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{template.description}</p>
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="project-name">Name</Label>
            <Input id="project-name" placeholder="Apollo Redesign" {...form.register('name')} />
            {form.formState.errors.name && (
              <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="project-description">Description</Label>
            <Textarea
              id="project-description"
              rows={2}
              placeholder="What is this project about?"
              {...form.register('description')}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select
                defaultValue="MEDIUM"
                onValueChange={(value) => form.setValue('priority', value as ProjectValues['priority'])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((priority) => (
                    <SelectItem key={priority.value} value={priority.value}>
                      {priority.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="project-due">Deadline</Label>
              <Input id="project-due" type="date" {...form.register('dueDate')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="project-tags">Tags</Label>
              <Input id="project-tags" placeholder="frontend, q3" {...form.register('tags')} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? <Spinner className="text-primary-foreground" /> : 'Create project'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
