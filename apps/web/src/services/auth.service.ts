import { api } from '@/lib/api';
import type { CurrentUser } from '@/types';
import type {
  ChangePasswordValues,
  LoginValues,
  RegisterValues,
} from '@/lib/validators';

export interface AuthResponse {
  user: CurrentUser;
  accessToken: string;
  refreshToken: string;
}

export const authService = {
  register: (values: RegisterValues) =>
    api.post<AuthResponse>('/auth/register', values).then((r) => r.data),

  login: (values: LoginValues) =>
    api.post<AuthResponse>('/auth/login', values).then((r) => r.data),

  logout: (refreshToken: string | null) =>
    api.post('/auth/logout', refreshToken ? { refreshToken } : {}).then((r) => r.data),

  logoutAll: () => api.post('/auth/logout-all').then((r) => r.data),

  me: () => api.get<CurrentUser>('/auth/me').then((r) => r.data),

  forgotPassword: (email: string) =>
    api.post('/auth/forgot-password', { email }).then((r) => r.data),

  resetPassword: (token: string, password: string) =>
    api.post('/auth/reset-password', { token, password }).then((r) => r.data),

  verifyEmail: (token: string) => api.post('/auth/verify-email', { token }).then((r) => r.data),

  resendVerification: () => api.post('/auth/resend-verification').then((r) => r.data),

  changePassword: (values: ChangePasswordValues) =>
    api.post('/auth/change-password', values).then((r) => r.data),
};
