'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/shared/spinner';
import { authService } from '@/services/auth.service';
import { apiErrorMessage } from '@/lib/api';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const startedRef = useRef(false);

  const verify = useMutation({
    mutationFn: () => authService.verifyEmail(token),
  });

  useEffect(() => {
    if (token && !startedRef.current) {
      startedRef.current = true;
      verify.mutate();
    }
  }, [token, verify]);

  return (
    <Card>
      <CardContent className="flex flex-col items-center py-10 text-center">
        {!token || verify.isError ? (
          <>
            <XCircle className="mb-4 h-10 w-10 text-destructive" />
            <h2 className="font-semibold">Verification failed</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {token ? apiErrorMessage(verify.error) : 'This verification link is invalid.'}
            </p>
          </>
        ) : verify.isSuccess ? (
          <>
            <CheckCircle2 className="mb-4 h-10 w-10 text-emerald-500" />
            <h2 className="font-semibold">Email verified</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              You&apos;re all set. Head to your dashboard to start shipping.
            </p>
          </>
        ) : (
          <>
            <Spinner className="mb-4 h-8 w-8" />
            <p className="text-sm text-muted-foreground">Verifying your email…</p>
          </>
        )}
        <Button className="mt-6" asChild>
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailContent />
    </Suspense>
  );
}
