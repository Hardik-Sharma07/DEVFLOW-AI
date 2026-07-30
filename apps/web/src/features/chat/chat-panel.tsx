'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, isSameDay } from 'date-fns';
import { ImagePlus, Loader2, Send, Smile } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { UserAvatar } from '@/components/shared/user-avatar';
import { chatService, filesService } from '@/services/misc.service';
import { apiErrorMessage } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { QUICK_EMOJIS } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import type { ChatRead, Message, UserSummary } from '@/types';

interface ChatPanelProps {
  projectId: string;
  onlineUsers: UserSummary[];
}

export function ChatPanel({ projectId, onlineUsers }: ChatPanelProps) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const [body, setBody] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Map<string, UserSummary>>(new Map());
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const history = useInfiniteQuery({
    queryKey: ['chat', projectId],
    queryFn: ({ pageParam }) => chatService.history(projectId, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  // Newest-first pages → oldest-first flat list for display.
  const messages: Message[] = (history.data?.pages ?? [])
    .flatMap((page) => page.items)
    .reverse();
  const reads: ChatRead[] = history.data?.pages[0]?.reads ?? [];

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (messages.length > 0) scrollToBottom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  // Mark read when the panel is open and messages change.
  useEffect(() => {
    if (messages.length > 0) void chatService.markRead(projectId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, messages.length]);

  useSocketEvent<Message>('chat:message', (message) => {
    if (message.projectId !== projectId) return;
    queryClient.invalidateQueries({ queryKey: ['chat', projectId] });
  });
  useSocketEvent<{ messageId: string }>('chat:reaction', () => {
    queryClient.invalidateQueries({ queryKey: ['chat', projectId] });
  });
  useSocketEvent<{ messageId: string }>('chat:deleted', () => {
    queryClient.invalidateQueries({ queryKey: ['chat', projectId] });
  });
  useSocketEvent<ChatRead>('chat:read', (read) => {
    if (read.projectId === projectId) {
      queryClient.invalidateQueries({ queryKey: ['chat', projectId] });
    }
  });
  useSocketEvent<{ projectId: string; user: UserSummary; isTyping: boolean }>(
    'chat:typing',
    (payload) => {
      if (payload.projectId !== projectId || payload.user.id === user?.id) return;
      setTypingUsers((current) => {
        const next = new Map(current);
        if (payload.isTyping) next.set(payload.user.id, payload.user);
        else next.delete(payload.user.id);
        return next;
      });
      if (payload.isTyping) {
        setTimeout(() => {
          setTypingUsers((current) => {
            const next = new Map(current);
            next.delete(payload.user.id);
            return next;
          });
        }, 4000);
      }
    },
  );

  const send = useMutation({
    mutationFn: () => chatService.send(projectId, body.trim() || '📎', pendingImage ?? undefined),
    onSuccess: () => {
      setBody('');
      setPendingImage(null);
      emitTyping(false);
      queryClient.invalidateQueries({ queryKey: ['chat', projectId] });
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const emitTyping = (isTyping: boolean) => {
    getSocket()?.emit('chat:typing', { projectId, isTyping });
  };

  const onBodyChange = (value: string) => {
    setBody(value);
    emitTyping(true);
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => emitTyping(false), 2000);
  };

  const onImagePick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await filesService.upload(file, { projectId });
      setPendingImage(uploaded.url);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setUploading(false);
    }
  };

  /** Latest message seen-by list (excluding the author). */
  const lastMessage = messages[messages.length - 1];
  const seenBy = lastMessage
    ? reads.filter(
        (read) =>
          read.userId !== lastMessage.authorId &&
          new Date(read.lastReadAt) >= new Date(lastMessage.createdAt) &&
          read.user,
      )
    : [];

  return (
    <div className="flex h-[calc(100vh-15rem)] flex-col rounded-xl border bg-card">
      {/* Online users */}
      <div className="flex items-center gap-2 border-b px-4 py-2.5">
        <span className="text-sm font-medium">Team chat</span>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="text-xs text-muted-foreground">{onlineUsers.length} online</span>
          <div className="ml-1 flex -space-x-1.5">
            {onlineUsers.slice(0, 5).map((online) => (
              <UserAvatar key={online.id} user={online} className="h-5 w-5 ring-2 ring-card" />
            ))}
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-1 overflow-y-auto p-4 scrollbar-thin">
        {history.hasNextPage && (
          <div className="pb-2 text-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => history.fetchNextPage()}
              disabled={history.isFetchingNextPage}
            >
              {history.isFetchingNextPage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Load older messages'}
            </Button>
          </div>
        )}
        {history.isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className={cn('h-12', i % 2 ? 'ml-auto w-2/3' : 'w-2/3')} />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">
            No messages yet — say hi to the team 👋
          </p>
        ) : (
          messages.map((message, index) => {
            const previous = messages[index - 1];
            const showDate =
              !previous || !isSameDay(new Date(previous.createdAt), new Date(message.createdAt));
            return (
              <div key={message.id}>
                {showDate && (
                  <div className="my-4 flex items-center gap-3">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-[11px] text-muted-foreground">
                      {format(new Date(message.createdAt), 'EEEE, MMM d')}
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                )}
                <ChatMessage
                  message={message}
                  isOwn={message.authorId === user?.id}
                  onReact={(emoji) => chatService.react(message.id, emoji)}
                  onDelete={() => chatService.remove(message.id)}
                />
              </div>
            );
          })
        )}

        {/* Seen status */}
        {seenBy.length > 0 && (
          <div className="flex items-center justify-end gap-1 pt-1">
            <span className="text-[10px] text-muted-foreground">Seen by</span>
            {seenBy.slice(0, 4).map((read) => (
              <UserAvatar key={read.userId} user={read.user} className="h-3.5 w-3.5" />
            ))}
          </div>
        )}

        {/* Typing indicator */}
        {typingUsers.size > 0 && (
          <div className="flex items-center gap-2 pt-2 text-xs text-muted-foreground">
            <span className="flex gap-0.5">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground"
                  style={{ animationDelay: `${i * 120}ms` }}
                />
              ))}
            </span>
            {Array.from(typingUsers.values())
              .map((typing) => typing.name)
              .join(', ')}{' '}
            {typingUsers.size === 1 ? 'is' : 'are'} typing…
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="border-t p-3">
        {pendingImage && (
          <div className="mb-2 flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pendingImage} alt="attachment preview" className="h-14 rounded-md border object-cover" />
            <Button variant="ghost" size="sm" onClick={() => setPendingImage(null)}>
              Remove
            </Button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Add emoji">
                <Smile className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-2" side="top">
              <div className="grid grid-cols-4 gap-1">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    className="rounded p-1.5 text-lg hover:bg-accent"
                    onClick={() => setBody((current) => current + emoji)}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <label className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md hover:bg-accent" aria-label="Attach image">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => onImagePick(event.target.files?.[0])}
            />
          </label>
          <Textarea
            rows={1}
            placeholder="Message the team…"
            className="min-h-9 flex-1 resize-none"
            value={body}
            onChange={(event) => onBodyChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                if (body.trim() || pendingImage) send.mutate();
              }
            }}
          />
          <Button
            size="icon"
            aria-label="Send message"
            onClick={() => send.mutate()}
            disabled={(!body.trim() && !pendingImage) || send.isPending}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function ChatMessage({
  message,
  isOwn,
  onReact,
  onDelete,
}: {
  message: Message;
  isOwn: boolean;
  onReact: (emoji: string) => void;
  onDelete: () => void;
}) {
  const reactionGroups = message.reactions.reduce<Record<string, number>>((groups, reaction) => {
    groups[reaction.emoji] = (groups[reaction.emoji] ?? 0) + 1;
    return groups;
  }, {});

  return (
    <div className={cn('group flex gap-2.5 py-1', isOwn && 'flex-row-reverse')}>
      <UserAvatar user={message.author} className="mt-1 h-7 w-7" />
      <div className={cn('max-w-[70%]', isOwn && 'text-right')}>
        <div className={cn('flex items-baseline gap-2', isOwn && 'flex-row-reverse')}>
          <span className="text-xs font-medium">{message.author.name}</span>
          <span className="text-[10px] text-muted-foreground">
            {format(new Date(message.createdAt), 'HH:mm')}
          </span>
        </div>
        <div
          className={cn(
            'mt-0.5 inline-block rounded-2xl px-3 py-1.5 text-left text-sm',
            isOwn ? 'rounded-tr-sm bg-primary text-primary-foreground' : 'rounded-tl-sm bg-muted',
          )}
        >
          {message.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={message.imageUrl}
              alt="shared attachment"
              className="mb-1 max-h-56 rounded-lg object-cover"
            />
          )}
          <span className="whitespace-pre-wrap break-words">{message.body}</span>
        </div>

        {/* Reactions */}
        <div className={cn('mt-1 flex items-center gap-1', isOwn && 'justify-end')}>
          {Object.entries(reactionGroups).map(([emoji, count]) => (
            <button
              key={emoji}
              onClick={() => onReact(emoji)}
              className="rounded-full border bg-card px-1.5 py-0.5 text-[11px] hover:bg-accent"
            >
              {emoji} {count}
            </button>
          ))}
          <Popover>
            <PopoverTrigger asChild>
              <button
                className="rounded-full border bg-card px-1.5 py-0.5 text-[11px] opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100"
                aria-label="React"
              >
                <Smile className="h-3 w-3" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-1.5" side="top">
              <div className="flex gap-1">
                {QUICK_EMOJIS.map((emoji) => (
                  <button key={emoji} className="rounded p-1 hover:bg-accent" onClick={() => onReact(emoji)}>
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          {isOwn && (
            <button
              onClick={onDelete}
              className="text-[11px] text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
            >
              delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
