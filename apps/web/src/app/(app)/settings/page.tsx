'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Camera, Github, ShieldAlert } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { UserAvatar } from '@/components/shared/user-avatar';
import { Spinner } from '@/components/shared/spinner';
import { useLogout } from '@/features/auth/use-auth';
import { authService } from '@/services/auth.service';
import { usersService } from '@/services/misc.service';
import { apiErrorMessage } from '@/lib/api';
import {
  changePasswordSchema,
  profileSchema,
  type ChangePasswordValues,
  type ProfileValues,
} from '@/lib/validators';
import { useAuthStore } from '@/store/auth-store';
import { cn } from '@/lib/utils';

function SettingsContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const logout = useLogout();
  const { theme, setTheme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    values: user
      ? { name: user.name, username: user.username ?? '', bio: user.bio ?? '' }
      : undefined,
  });

  const passwordForm = useForm<ChangePasswordValues>({ resolver: zodResolver(changePasswordSchema) });

  const activity = useQuery({
    queryKey: ['my-activity'],
    queryFn: () => usersService.myActivity(),
  });

  const refreshMe = async () => {
    const me = await authService.me();
    setUser(me);
    queryClient.invalidateQueries({ queryKey: ['me'] });
  };

  const updateProfile = useMutation({
    mutationFn: (values: ProfileValues) =>
      usersService.updateProfile({
        name: values.name,
        username: values.username || undefined,
        bio: values.bio || undefined,
      }),
    onSuccess: async () => {
      await refreshMe();
      toast.success('Profile updated');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const uploadAvatar = useMutation({
    mutationFn: (file: File) => usersService.uploadAvatar(file),
    onSuccess: async () => {
      await refreshMe();
      toast.success('Avatar updated');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const changePassword = useMutation({
    mutationFn: (values: ChangePasswordValues) => authService.changePassword(values),
    onSuccess: () => {
      passwordForm.reset();
      toast.success('Password changed');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const logoutAll = useMutation({
    mutationFn: authService.logoutAll,
    onSuccess: () => {
      toast.success('All other sessions signed out');
      logout.mutate();
    },
  });

  const deleteAccount = useMutation({
    mutationFn: (password?: string) => usersService.deleteAccount(password),
    onSuccess: () => logout.mutate(),
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Settings</h1>

      <Tabs defaultValue={searchParams.get('tab') ?? 'profile'}>
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
        </TabsList>

        {/* Profile */}
        <TabsContent value="profile" className="mt-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Profile</CardTitle>
              <CardDescription>How you appear to your teammates.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-center gap-4">
                <button
                  className="group relative"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Change avatar"
                >
                  <UserAvatar user={user} className="h-16 w-16 text-lg" />
                  <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                    {uploadAvatar.isPending ? (
                      <Spinner className="text-white" />
                    ) : (
                      <Camera className="h-5 w-5 text-white" />
                    )}
                  </span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) uploadAvatar.mutate(file);
                  }}
                />
                <div>
                  <p className="font-medium">{user?.name}</p>
                  <p className="text-sm text-muted-foreground">{user?.email}</p>
                  <div className="mt-1 flex gap-1.5">
                    {user?.emailVerified ? (
                      <Badge variant="success">verified</Badge>
                    ) : (
                      <Badge variant="secondary">unverified</Badge>
                    )}
                    {user?.accounts.map((account) => (
                      <Badge key={account.provider} variant="outline">
                        {account.provider === 'GITHUB' && <Github className="h-3 w-3" />}
                        {account.provider.toLowerCase()}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>

              <form
                className="space-y-4"
                onSubmit={profileForm.handleSubmit((values) => updateProfile.mutate(values))}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" {...profileForm.register('name')} />
                    {profileForm.formState.errors.name && (
                      <p className="text-xs text-destructive">{profileForm.formState.errors.name.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="username">Username</Label>
                    <Input id="username" placeholder="ada" {...profileForm.register('username')} />
                    {profileForm.formState.errors.username && (
                      <p className="text-xs text-destructive">{profileForm.formState.errors.username.message}</p>
                    )}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bio">Bio</Label>
                  <Textarea id="bio" rows={3} placeholder="A line about you…" {...profileForm.register('bio')} />
                </div>
                <Button type="submit" disabled={updateProfile.isPending}>
                  {updateProfile.isPending ? <Spinner className="text-primary-foreground" /> : 'Save changes'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Appearance */}
        <TabsContent value="appearance" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Appearance</CardTitle>
              <CardDescription>DevFlow is dark-first, but you choose.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-3 gap-3">
              {(['dark', 'light', 'system'] as const).map((option) => (
                <button
                  key={option}
                  onClick={() => setTheme(option)}
                  className={cn(
                    'rounded-xl border p-4 text-left capitalize transition-colors hover:bg-accent',
                    theme === option && 'border-primary bg-primary/5',
                  )}
                >
                  <div
                    className={cn(
                      'mb-3 h-14 rounded-lg border',
                      option === 'dark' && 'bg-zinc-900',
                      option === 'light' && 'bg-zinc-100',
                      option === 'system' && 'bg-gradient-to-r from-zinc-900 to-zinc-100',
                    )}
                  />
                  <span className="text-sm font-medium">{option}</span>
                </button>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Activity */}
        <TabsContent value="activity" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Recent activity</CardTitle>
              <CardDescription>Your latest actions across all projects.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {activity.isLoading ? (
                Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)
              ) : (activity.data?.items ?? []).length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No activity yet.</p>
              ) : (
                (activity.data?.items ?? []).map((event) => (
                  <div key={event.id} className="flex items-center gap-3 text-sm">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span className="min-w-0 flex-1 truncate">
                      {String(event.action).toLowerCase().replace(/_/g, ' ')}
                      {event.project && (
                        <span className="text-muted-foreground"> · {event.project.name}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(event.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Security */}
        <TabsContent value="security" className="mt-4 space-y-6">
          {user?.hasPassword && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Change password</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  className="space-y-4"
                  onSubmit={passwordForm.handleSubmit((values) => changePassword.mutate(values))}
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="currentPassword">Current password</Label>
                    <Input id="currentPassword" type="password" {...passwordForm.register('currentPassword')} />
                    {passwordForm.formState.errors.currentPassword && (
                      <p className="text-xs text-destructive">
                        {passwordForm.formState.errors.currentPassword.message}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="newPassword">New password</Label>
                    <Input id="newPassword" type="password" {...passwordForm.register('newPassword')} />
                    {passwordForm.formState.errors.newPassword && (
                      <p className="text-xs text-destructive">
                        {passwordForm.formState.errors.newPassword.message}
                      </p>
                    )}
                  </div>
                  <Button type="submit" disabled={changePassword.isPending}>
                    Update password
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Sessions</CardTitle>
              <CardDescription>Sign out from every device, including this one.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" onClick={() => logoutAll.mutate()}>
                Sign out everywhere
              </Button>
            </CardContent>
          </Card>

          <Card className="border-destructive/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm text-destructive">
                <ShieldAlert className="h-4 w-4" /> Delete account
              </CardTitle>
              <CardDescription>
                Permanently removes your account, owned projects and all associated data.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="destructive"
                onClick={() => {
                  const confirmed = window.confirm(
                    'This permanently deletes your account and all owned projects. Continue?',
                  );
                  if (!confirmed) return;
                  const password = user?.hasPassword
                    ? window.prompt('Enter your password to confirm:') ?? undefined
                    : undefined;
                  if (user?.hasPassword && !password) return;
                  deleteAccount.mutate(password);
                }}
              >
                Delete my account
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsContent />
    </Suspense>
  );
}
