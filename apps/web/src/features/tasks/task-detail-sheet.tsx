'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow } from 'date-fns';
import {
  CalendarDays,
  Check,
  Eye,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Tag,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Markdown } from '@/components/shared/markdown';
import { UserAvatar } from '@/components/shared/user-avatar';
import { CommentsSection } from './comments-section';
import { tasksService } from '@/services/tasks.service';
import { filesService } from '@/services/misc.service';
import { apiErrorMessage } from '@/lib/api';
import { PRIORITIES, TASK_STATUSES } from '@/lib/constants';
import { cn, formatBytes } from '@/lib/utils';
import type { Project, TaskStatus } from '@/types';

const UNASSIGNED = 'unassigned';

interface TaskDetailSheetProps {
  taskId: string | null;
  project: Project;
  onClose: () => void;
  canEdit: boolean;
}

export function TaskDetailSheet({ taskId, project, onClose, canEdit }: TaskDetailSheetProps) {
  const queryClient = useQueryClient();
  const open = Boolean(taskId);

  const task = useQuery({
    queryKey: ['task', taskId],
    queryFn: () => tasksService.get(taskId as string),
    enabled: open,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['task', taskId] });
    queryClient.invalidateQueries({ queryKey: ['board', project.id] });
  };

  const update = useMutation({
    mutationFn: (input: Parameters<typeof tasksService.update>[1]) =>
      tasksService.update(taskId as string, input),
    onSuccess: invalidate,
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: () => tasksService.remove(taskId as string),
    onSuccess: () => {
      invalidate();
      onClose();
      toast.success('Task deleted');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const data = task.data;

  return (
    <Sheet open={open} onOpenChange={(value) => !value && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 scrollbar-thin sm:max-w-xl">
        {task.isLoading || !data ? (
          <div className="space-y-4 p-6">
            <Skeleton className="h-7 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : (
          <>
            <div className="space-y-4 p-6 pb-4">
              <EditableTitle
                title={data.title}
                canEdit={canEdit}
                onSave={(title) => update.mutate({ title })}
              />
              {data.parent && (
                <p className="text-xs text-muted-foreground">
                  Subtask of <span className="font-medium text-foreground">{data.parent.title}</span>
                </p>
              )}

              {/* Meta grid */}
              <div className="grid grid-cols-2 gap-3">
                <MetaField label="Status">
                  <Select
                    value={data.status}
                    disabled={!canEdit}
                    onValueChange={(value) => update.mutate({ status: value as TaskStatus })}
                  >
                    <SelectTrigger className="h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TASK_STATUSES.map((status) => (
                        <SelectItem key={status.value} value={status.value}>
                          <span className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: status.color }} />
                            {status.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </MetaField>
                <MetaField label="Priority">
                  <Select
                    value={data.priority}
                    disabled={!canEdit}
                    onValueChange={(value) => update.mutate({ priority: value })}
                  >
                    <SelectTrigger className="h-8">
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
                </MetaField>
                <MetaField label="Assignee" icon={User}>
                  <Select
                    value={data.assigneeId ?? UNASSIGNED}
                    disabled={!canEdit}
                    onValueChange={(value) =>
                      update.mutate({ assigneeId: value === UNASSIGNED ? null : value })
                    }
                  >
                    <SelectTrigger className="h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                      {project.members.map((member) => (
                        <SelectItem key={member.userId} value={member.userId}>
                          {member.user.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </MetaField>
                <MetaField label="Due date" icon={CalendarDays}>
                  <Input
                    type="date"
                    className="h-8"
                    disabled={!canEdit}
                    value={data.dueDate ? data.dueDate.slice(0, 10) : ''}
                    onChange={(event) =>
                      update.mutate({ dueDate: event.target.value || null })
                    }
                  />
                </MetaField>
              </div>

              {/* Labels */}
              <MetaField label="Labels" icon={Tag}>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(project.labels ?? []).map((label) => {
                    const active = data.labels.some((l) => l.label.id === label.id);
                    return (
                      <button
                        key={label.id}
                        disabled={!canEdit}
                        onClick={() => {
                          const current = data.labels.map((l) => l.label.id);
                          update.mutate({
                            labelIds: active
                              ? current.filter((id) => id !== label.id)
                              : [...current, label.id],
                          });
                        }}
                        className={cn(
                          'rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors',
                          active ? 'border-transparent' : 'border-dashed opacity-60 hover:opacity-100',
                        )}
                        style={
                          active
                            ? { color: label.color, backgroundColor: `${label.color}1f` }
                            : { color: label.color }
                        }
                      >
                        {label.name}
                      </button>
                    );
                  })}
                  {(project.labels ?? []).length === 0 && (
                    <span className="text-xs text-muted-foreground">
                      No labels in this project yet.
                    </span>
                  )}
                </div>
              </MetaField>

              <Separator />

              {/* Description */}
              <DescriptionEditor
                description={data.description}
                canEdit={canEdit}
                onSave={(description) => update.mutate({ description })}
              />

              {/* Subtasks */}
              <SubtasksSection
                projectId={project.id}
                parentId={data.id}
                subtasks={data.subtasks}
                canEdit={canEdit}
                onChanged={invalidate}
              />

              {/* Attachments */}
              <AttachmentsSection
                taskId={data.id}
                attachments={data.attachments}
                canEdit={canEdit}
                onChanged={invalidate}
              />

              <Separator />

              {/* Comments */}
              <CommentsSection taskId={data.id} members={project.members} canComment={canEdit} />

              {/* Activity */}
              <div>
                <SectionLabel>Activity</SectionLabel>
                <div className="space-y-2.5">
                  {data.activity.slice(0, 10).map((event) => (
                    <div key={event.id} className="flex items-center gap-2 text-xs text-muted-foreground">
                      <UserAvatar user={event.user} className="h-5 w-5" />
                      <span>
                        <span className="font-medium text-foreground">{event.user.name}</span>{' '}
                        {describeActivity(event.action)}
                      </span>
                      <span className="ml-auto shrink-0">
                        {formatDistanceToNow(new Date(event.createdAt), { addSuffix: true })}
                      </span>
                    </div>
                  ))}
                  {data.activity.length === 0 && (
                    <p className="text-xs text-muted-foreground">No activity yet.</p>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-auto flex items-center justify-between border-t px-6 py-3 text-xs text-muted-foreground">
              <span>Created {format(new Date(data.createdAt), 'MMM d, yyyy')} by {data.creator.name}</span>
              {canEdit && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    if (window.confirm('Delete this task?')) remove.mutate();
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </p>
  );
}

function MetaField({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
        {Icon && <Icon className="h-3 w-3" />}
        {label}
      </p>
      {children}
    </div>
  );
}

function EditableTitle({
  title,
  canEdit,
  onSave,
}: {
  title: string;
  canEdit: boolean;
  onSave: (title: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  useEffect(() => setValue(title), [title]);

  if (!editing) {
    return (
      <SheetTitle
        className={cn('pr-8 text-lg leading-snug', canEdit && 'cursor-text hover:opacity-80')}
        onClick={() => canEdit && setEditing(true)}
      >
        {title}
      </SheetTitle>
    );
  }
  return (
    <Input
      autoFocus
      value={value}
      className="text-lg font-semibold"
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => {
        setEditing(false);
        if (value.trim() && value !== title) onSave(value.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
        if (event.key === 'Escape') {
          setValue(title);
          setEditing(false);
        }
      }}
    />
  );
}

function DescriptionEditor({
  description,
  canEdit,
  onSave,
}: {
  description: string | null;
  canEdit: boolean;
  onSave: (description: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(description ?? '');
  useEffect(() => setValue(description ?? ''), [description]);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <SectionLabel>Description</SectionLabel>
        {canEdit && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-xs"
            onClick={() => setEditing(!editing)}
          >
            {editing ? (
              <>
                <Eye className="h-3 w-3" /> Preview
              </>
            ) : (
              <>
                <Pencil className="h-3 w-3" /> Edit
              </>
            )}
          </Button>
        )}
      </div>
      {editing ? (
        <div className="space-y-2">
          <Textarea
            rows={6}
            placeholder="Add a description… markdown supported"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              onClick={() => {
                setEditing(false);
                onSave(value);
              }}
            >
              <Check className="h-3.5 w-3.5" /> Save
            </Button>
          </div>
        </div>
      ) : description ? (
        <Markdown>{description}</Markdown>
      ) : (
        <p className="text-sm text-muted-foreground">No description.</p>
      )}
    </div>
  );
}

function SubtasksSection({
  projectId,
  parentId,
  subtasks,
  canEdit,
  onChanged,
}: {
  projectId: string;
  parentId: string;
  subtasks: Array<{ id: string; title: string; status: string }>;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [title, setTitle] = useState('');
  const [adding, setAdding] = useState(false);

  const create = useMutation({
    mutationFn: () => tasksService.create(projectId, { title: title.trim(), parentId }),
    onSuccess: () => {
      setTitle('');
      onChanged();
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const toggle = useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) =>
      tasksService.update(id, { status: done ? 'COMPLETED' : 'TODO' }),
    onSuccess: onChanged,
  });

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <SectionLabel>
          Subtasks{' '}
          {subtasks.length > 0 &&
            `(${subtasks.filter((s) => s.status === 'COMPLETED').length}/${subtasks.length})`}
        </SectionLabel>
        {canEdit && (
          <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={() => setAdding(true)}>
            <Plus className="h-3 w-3" /> Add
          </Button>
        )}
      </div>
      <div className="space-y-1">
        {subtasks.map((subtask) => (
          <label
            key={subtask.id}
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
          >
            <input
              type="checkbox"
              className="accent-current"
              checked={subtask.status === 'COMPLETED'}
              disabled={!canEdit}
              onChange={(event) => toggle.mutate({ id: subtask.id, done: event.target.checked })}
            />
            <span className={cn(subtask.status === 'COMPLETED' && 'text-muted-foreground line-through')}>
              {subtask.title}
            </span>
          </label>
        ))}
        {adding && (
          <Input
            autoFocus
            placeholder="Subtask title… (Enter to add)"
            className="h-8"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && title.trim()) create.mutate();
              if (event.key === 'Escape') setAdding(false);
            }}
            onBlur={() => !title.trim() && setAdding(false)}
          />
        )}
        {subtasks.length === 0 && !adding && (
          <p className="text-xs text-muted-foreground">Break this task down into smaller steps.</p>
        )}
      </div>
    </div>
  );
}

function AttachmentsSection({
  taskId,
  attachments,
  canEdit,
  onChanged,
}: {
  taskId: string;
  attachments: Array<{
    id: string;
    name: string;
    url: string;
    mimeType: string;
    size: number;
  }>;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [uploading, setUploading] = useState(false);

  const onUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      await filesService.upload(file, { taskId });
      onChanged();
      toast.success('File attached');
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <SectionLabel>Attachments {attachments.length > 0 && `(${attachments.length})`}</SectionLabel>
        {canEdit && (
          <label className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium hover:bg-accent">
            {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
            Upload
            <input
              type="file"
              className="hidden"
              accept="image/*,video/*,.pdf,.zip,.txt,.md,.json"
              onChange={(event) => onUpload(event.target.files?.[0])}
            />
          </label>
        )}
      </div>
      <div className="space-y-1.5">
        {attachments.map((file) => (
          <div key={file.id} className="flex items-center gap-2 rounded-md border p-2">
            {file.mimeType.startsWith('image/') ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={file.url} alt={file.name} className="h-9 w-9 rounded object-cover" />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded bg-muted">
                <Paperclip className="h-4 w-4 text-muted-foreground" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="block truncate text-sm font-medium hover:text-primary"
              >
                {file.name}
              </a>
              <p className="text-[11px] text-muted-foreground">{formatBytes(file.size)}</p>
            </div>
            {canEdit && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Remove attachment"
                onClick={async () => {
                  await filesService.remove(file.id);
                  onChanged();
                }}
              >
                <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            )}
          </div>
        ))}
        {attachments.length === 0 && (
          <p className="text-xs text-muted-foreground">Images, PDFs, ZIPs and videos up to 25 MB.</p>
        )}
      </div>
    </div>
  );
}

function describeActivity(action: string): string {
  const map: Record<string, string> = {
    TASK_CREATED: 'created this task',
    TASK_UPDATED: 'updated this task',
    TASK_MOVED: 'moved this task',
    TASK_COMPLETED: 'completed this task',
    TASK_ASSIGNED: 'changed the assignee',
    COMMENT_ADDED: 'commented',
    FILE_UPLOADED: 'attached a file',
    AI_GENERATED: 'ran an AI generation',
  };
  return map[action] ?? action.toLowerCase().replace(/_/g, ' ');
}
