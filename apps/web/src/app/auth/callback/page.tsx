'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { FullPageSpinner } from '@/components/shared/spinner';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/store/auth-store';

/**
 * OAuth landing page. The API redirects here with tokens in the URL fragment
 * (never sent to any server). We store them, hydrate the profile and clean
 * the URL before entering the app.
 */
export default function OAuthCallbackPage() {
  const router = useRouter();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');

    if (!accessToken || !refreshToken) {
      router.replace('/login?error=OAuth%20sign-in%20failed');
      return;
    }

    useAuthStore.getState().setTokens(accessToken, refreshToken);
    window.history.replaceState(null, '', window.location.pathname);

    authService
      .me()
      .then((user) => {
        useAuthStore.getState().setUser(user);
        router.replace('/dashboard');
      })
      .catch(() => router.replace('/login?error=Could%20not%20load%20your%20profile'));
  }, [router]);

  return <FullPageSpinner />;
}
