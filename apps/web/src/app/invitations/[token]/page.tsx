'use client';

import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Mail } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Logo } from '@/components/shared/logo';
import { Spinner } from '@/components/shared/spinner';
import { UserAvatar } from '@/components/shared/user-avatar';
import { projectsService } from '@/services/projects.service';
import { apiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/store/auth-store';

export default function InvitationPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const isAuthenticated = useAuthStore((state) => Boolean(state.accessToken));

  const invitation = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => projectsService.invitationByToken(token),
    enabled: isAuthenticated && Boolean(token),
    retry: false,
  });

  const accept = useMutation({
    mutationFn: () => projectsService.acceptInvitation(token),
    onSuccess: (data) => {
      toast.success('Welcome to the project!');
      router.replace(`/projects/${data.projectId}`);
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const decline = useMutation({
    mutationFn: () => projectsService.declineInvitation(token),
    onSuccess: () => router.replace('/dashboard'),
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="mb-8">
        <Logo />
      </div>
      <Card className="w-full max-w-sm">
        <CardContent className="flex flex-col items-center py-10 text-center">
          {!isAuthenticated ? (
            <>
              <Mail className="mb-4 h-10 w-10 text-primary" />
              <h2 className="font-semibold">You&apos;ve been invited</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Sign in (with the invited email) to view and accept this invitation.
              </p>
              <Button
                className="mt-6"
                onClick={() => router.push(`/login?next=/invitations/${token}`)}
              >
                Sign in to continue
              </Button>
            </>
          ) : invitation.isLoading ? (
            <Spinner className="h-6 w-6" />
          ) : invitation.isError || !invitation.data ? (
            <p className="text-sm text-muted-foreground">
              This invitation is invalid or has expired.
            </p>
          ) : (
            <>
              <UserAvatar user={invitation.data.invitedBy} className="mb-4 h-12 w-12" />
              <h2 className="font-semibold">
                {invitation.data.invitedBy?.name} invited you to{' '}
                <span className="text-primary">{invitation.data.project?.name}</span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                You&apos;ll join as {invitation.data.role.toLowerCase()}.
              </p>
              <div className="mt-6 flex gap-3">
                <Button onClick={() => accept.mutate()} disabled={accept.isPending}>
                  {accept.isPending ? <Spinner className="text-primary-foreground" /> : 'Accept invitation'}
                </Button>
                <Button variant="outline" onClick={() => decline.mutate()} disabled={decline.isPending}>
                  Decline
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
