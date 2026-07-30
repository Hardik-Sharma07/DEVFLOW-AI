'use client';

import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { authService, type AuthResponse } from '@/services/auth.service';
import { apiErrorMessage } from '@/lib/api';
import { disconnectSocket } from '@/lib/socket';
import { useAuthStore } from '@/store/auth-store';
import type { LoginValues, RegisterValues } from '@/lib/validators';

function applySession(data: AuthResponse): void {
  const { setTokens, setUser } = useAuthStore.getState();
  setTokens(data.accessToken, data.refreshToken);
  setUser(data.user);
}

export function useLogin() {
  const router = useRouter();
  return useMutation({
    mutationFn: (values: LoginValues) => authService.login(values),
    onSuccess: (data) => {
      applySession(data);
      router.replace('/dashboard');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });
}

export function useRegister() {
  const router = useRouter();
  return useMutation({
    mutationFn: (values: RegisterValues) => authService.register(values),
    onSuccess: (data) => {
      applySession(data);
      toast.success('Welcome! Check your inbox to verify your email.');
      router.replace('/dashboard');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });
}

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => authService.logout(useAuthStore.getState().refreshToken),
    onSettled: () => {
      useAuthStore.getState().clear();
      disconnectSocket();
      queryClient.clear();
      router.replace('/login');
    },
  });
}
