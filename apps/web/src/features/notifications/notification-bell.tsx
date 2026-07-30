'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Bell, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { UserAvatar } from '@/components/shared/user-avatar';
import { notificationsService } from '@/services/misc.service';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { cn } from '@/lib/utils';
import type { AppNotification } from '@/types';

export function notificationHref(notification: AppNotification): string {
  const data = notification.data ?? {};
  if (data.taskId && data.projectId) return `/projects/${data.projectId}?task=${data.taskId}`;
  if (data.invitationToken) return `/invitations/${data.invitationToken}`;
  if (data.projectId) return `/projects/${data.projectId}`;
  return '/notifications';
}

export function NotificationBell() {
  const queryClient = useQueryClient();

  const { data: unread } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsService.unreadCount,
    refetchInterval: 60_000,
  });

  const { data: latest } = useQuery({
    queryKey: ['notifications', 'latest'],
    queryFn: () => notificationsService.list(1),
  });

  useSocketEvent<AppNotification>('notification:new', (notification) => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    toast(notification.title, {
      description: notification.body ?? undefined,
      action: { label: 'View', onClick: () => (window.location.href = notificationHref(notification)) },
    });
  });

  const count = unread?.count ?? 0;
  const items = latest?.items ?? [];

  const markAll = async () => {
    await notificationsService.markAllRead();
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell className="h-4 w-4" />
          {count > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <span className="text-sm font-semibold">Notifications</span>
          {count > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={markAll}>
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-96">
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              You&apos;re all caught up 🎉
            </p>
          ) : (
            <div className="divide-y">
              {items.slice(0, 8).map((notification) => (
                <Link
                  key={notification.id}
                  href={notificationHref(notification)}
                  onClick={() => notificationsService.markRead(notification.id)}
                  className={cn(
                    'flex gap-3 px-4 py-3 transition-colors hover:bg-accent',
                    !notification.read && 'bg-primary/5',
                  )}
                >
                  <UserAvatar user={notification.actor} className="mt-0.5 h-8 w-8" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{notification.title}</p>
                    {notification.body && (
                      <p className="truncate text-xs text-muted-foreground">{notification.body}</p>
                    )}
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                  {!notification.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                </Link>
              ))}
            </div>
          )}
        </ScrollArea>
        <div className="border-t p-2">
          <Button variant="ghost" size="sm" className="w-full" asChild>
            <Link href="/notifications">View all</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
