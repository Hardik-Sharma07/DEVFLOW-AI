'use client';

import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { AtSign, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Markdown } from '@/components/shared/markdown';
import { UserAvatar } from '@/components/shared/user-avatar';
import { commentsService } from '@/services/misc.service';
import { apiErrorMessage } from '@/lib/api';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { useAuthStore } from '@/store/auth-store';
import type { ProjectMember } from '@/types';

interface CommentsSectionProps {
  taskId: string;
  members: ProjectMember[];
  canComment: boolean;
}

/**
 * Threaded comments with @mentions: typing "@" opens a member picker;
 * selected mentions are resolved to user ids and trigger notifications.
 */
export function CommentsSection({ taskId, members, canComment }: CommentsSectionProps) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const [body, setBody] = useState('');
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const comments = useQuery({
    queryKey: ['comments', taskId],
    queryFn: () => commentsService.list(taskId),
  });

  useSocketEvent<{ taskId: string }>('comment:created', (payload) => {
    if (payload.taskId === taskId) {
      queryClient.invalidateQueries({ queryKey: ['comments', taskId] });
    }
  });

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    return members
      .filter((member) => member.user.name.toLowerCase().includes(mentionQuery.toLowerCase()))
      .slice(0, 5);
  }, [members, mentionQuery]);

  const create = useMutation({
    mutationFn: () => {
      // Resolve @Name mentions to member ids.
      const mentions = members
        .filter((member) => body.includes(`@${member.user.name}`))
        .map((member) => member.userId);
      return commentsService.create(taskId, body.trim(), mentions);
    },
    onSuccess: () => {
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['comments', taskId] });
      queryClient.invalidateQueries({ queryKey: ['task', taskId] });
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => commentsService.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['comments', taskId] }),
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const onBodyChange = (value: string) => {
    setBody(value);
    const caret = textareaRef.current?.selectionStart ?? value.length;
    const beforeCaret = value.slice(0, caret);
    const match = beforeCaret.match(/@([\w ]*)$/);
    setMentionQuery(match ? match[1] : null);
  };

  const insertMention = (name: string) => {
    setBody((current) => current.replace(/@([\w ]*)$/, `@${name} `));
    setMentionQuery(null);
    textareaRef.current?.focus();
  };

  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Comments {comments.data?.length ? `(${comments.data.length})` : ''}
      </p>

      <div className="space-y-4">
        {comments.isLoading ? (
          <>
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </>
        ) : (
          comments.data?.map((comment) => (
            <div key={comment.id} className="group flex gap-2.5">
              <UserAvatar user={comment.author} className="mt-0.5 h-7 w-7" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium">{comment.author.name}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                  </span>
                  {comment.authorId === userId && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="ml-auto opacity-0 transition-opacity group-hover:opacity-100"
                      aria-label="Delete comment"
                      onClick={() => remove.mutate(comment.id)}
                    >
                      <Trash2 className="h-3 w-3 text-muted-foreground" />
                    </Button>
                  )}
                </div>
                <Markdown className="mt-0.5">{comment.body}</Markdown>
              </div>
            </div>
          ))
        )}
        {comments.data?.length === 0 && (
          <p className="text-xs text-muted-foreground">Start the discussion — @mention teammates to loop them in.</p>
        )}
      </div>

      {canComment && (
        <div className="relative mt-4">
          {mentionQuery !== null && mentionCandidates.length > 0 && (
            <div className="absolute bottom-full z-10 mb-1 w-56 rounded-md border bg-popover p-1 shadow-md">
              {mentionCandidates.map((member) => (
                <button
                  key={member.userId}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
                  onClick={() => insertMention(member.user.name)}
                >
                  <UserAvatar user={member.user} className="h-5 w-5" />
                  {member.user.name}
                </button>
              ))}
            </div>
          )}
          <Textarea
            ref={textareaRef}
            rows={2}
            placeholder="Write a comment… markdown & @mentions supported"
            value={body}
            onChange={(event) => onBodyChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && body.trim()) {
                create.mutate();
              }
            }}
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <AtSign className="h-3 w-3" /> Type @ to mention · ⌘↵ to send
            </span>
            <Button size="sm" onClick={() => create.mutate()} disabled={!body.trim() || create.isPending}>
              <Send className="h-3.5 w-3.5" /> Comment
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
