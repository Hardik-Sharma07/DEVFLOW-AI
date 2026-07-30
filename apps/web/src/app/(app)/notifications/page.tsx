'use client';

import Link from 'next/link';
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { UserAvatar } from '@/components/shared/user-avatar';
import { notificationHref } from '@/features/notifications/notification-bell';
import { notificationsService } from '@/services/misc.service';
import { cn } from '@/lib/utils';

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);

  const notifications = useQuery({
    queryKey: ['notifications', 'page', tab, page],
    queryFn: () => notificationsService.list(page, tab === 'unread'),
    placeholderData: keepPreviousData,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });

  const markAll = useMutation({ mutationFn: notificationsService.markAllRead, onSuccess: invalidate });
  const remove = useMutation({
    mutationFn: (id: string) => notificationsService.remove(id),
    onSuccess: invalidate,
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Inbox"
        description="Assignments, mentions, deadlines and AI completions"
        actions={
          <Button variant="outline" size="sm" onClick={() => markAll.mutate()}>
            <CheckCheck className="h-3.5 w-3.5" /> Mark all read
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(value) => { setTab(value as 'all' | 'unread'); setPage(1); }}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">Unread</TabsTrigger>
        </TabsList>
      </Tabs>

      {notifications.isLoading ? (
        <div className="space-y-1.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      ) : notifications.data?.items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="All clear"
          description={tab === 'unread' ? 'No unread notifications.' : 'Notifications will show up here.'}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border">
          {notifications.data?.items.map((notification, index) => (
            <div
              key={notification.id}
              className={cn(
                'group flex items-center gap-3 bg-card px-4 py-3 transition-colors hover:bg-accent',
                index > 0 && 'border-t',
                !notification.read && 'bg-primary/5',
              )}
            >
              <UserAvatar user={notification.actor} className="h-8 w-8" />
              <Link
                href={notificationHref(notification)}
                className="min-w-0 flex-1"
                onClick={() => notificationsService.markRead(notification.id).then(invalidate)}
              >
                <p className="truncate text-sm font-medium">{notification.title}</p>
                {notification.body && (
                  <p className="truncate text-xs text-muted-foreground">{notification.body}</p>
                )}
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                </p>
              </Link>
              {!notification.read && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete notification"
                className="opacity-0 transition-opacity group-hover:opacity-100"
                onClick={() => remove.mutate(notification.id)}
              >
                <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {(notifications.data?.meta.pages ?? 1) > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {notifications.data?.meta.pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= (notifications.data?.meta.pages ?? 1)}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
