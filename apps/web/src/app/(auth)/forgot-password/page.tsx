'use client';

import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/shared/spinner';
import { authService } from '@/services/auth.service';
import { apiErrorMessage } from '@/lib/api';
import { forgotPasswordSchema, type ForgotPasswordValues } from '@/lib/validators';

export default function ForgotPasswordPage() {
  const form = useForm<ForgotPasswordValues>({ resolver: zodResolver(forgotPasswordSchema) });
  const request = useMutation({
    mutationFn: (values: ForgotPasswordValues) => authService.forgotPassword(values.email),
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  if (request.isSuccess) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center py-10 text-center">
          <MailCheck className="mb-4 h-10 w-10 text-primary" />
          <h2 className="font-semibold">Check your inbox</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            If an account exists for that email, a reset link is on its way. It expires in 30
            minutes.
          </p>
          <Button variant="outline" className="mt-6" asChild>
            <Link href="/login">Back to sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reset your password</CardTitle>
        <CardDescription>We&apos;ll email you a secure reset link</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="space-y-4" onSubmit={form.handleSubmit((values) => request.mutate(values))}>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" placeholder="you@company.com" {...form.register('email')} />
            {form.formState.errors.email && (
              <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={request.isPending}>
            {request.isPending ? <Spinner className="text-primary-foreground" /> : 'Send reset link'}
          </Button>
        </form>
        <p className="text-center text-sm text-muted-foreground">
          Remembered it?{' '}
          <Link href="/login" className="text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
