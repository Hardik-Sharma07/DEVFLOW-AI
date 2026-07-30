'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MailWarning } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FullPageSpinner } from '@/components/shared/spinner';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { CommandPalette } from './command-palette';
import { authService } from '@/services/auth.service';
import { getSocket } from '@/lib/socket';
import { useAuthStore } from '@/store/auth-store';

/**
 * Protected shell: guards routes client-side, hydrates the profile, opens
 * the realtime socket and renders the workspace chrome.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const accessToken = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const [hydrated, setHydrated] = useState(false);

  // zustand/persist rehydrates after first render — wait before deciding auth.
  useEffect(() => setHydrated(true), []);

  useEffect(() => {
    if (hydrated && !accessToken) router.replace('/login');
  }, [hydrated, accessToken, router]);

  const profile = useQuery({
    queryKey: ['me'],
    queryFn: authService.me,
    enabled: Boolean(accessToken),
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (profile.data) setUser(profile.data);
  }, [profile.data, setUser]);

  useEffect(() => {
    if (accessToken) getSocket();
  }, [accessToken]);

  if (!hydrated || !accessToken) return <FullPageSpinner />;

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        {user && !user.emailVerified && <VerifyEmailBanner />}
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
      <CommandPalette />
    </div>
  );
}

function VerifyEmailBanner() {
  const [sending, setSending] = useState(false);

  const resend = async () => {
    setSending(true);
    try {
      await authService.resendVerification();
      toast.success('Verification email sent — check your inbox.');
    } catch {
      toast.error('Could not send the email. Try again in a minute.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 border-b bg-amber-500/10 px-4 py-2 text-sm text-amber-700 dark:text-amber-400">
      <span className="flex items-center gap-2">
        <MailWarning className="h-4 w-4" />
        Verify your email address to secure your account.
      </span>
      <Button size="sm" variant="outline" onClick={resend} disabled={sending}>
        Resend email
      </Button>
    </div>
  );
}
