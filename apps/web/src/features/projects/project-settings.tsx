'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, Plus, Trash2, UserMinus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { UserAvatar } from '@/components/shared/user-avatar';
import { projectsService } from '@/services/projects.service';
import { apiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/store/auth-store';
import type { Project, ProjectRole } from '@/types';

const LABEL_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];

interface ProjectSettingsProps {
  project: Project;
  myRole: ProjectRole;
}

export function ProjectSettings({ project, myRole }: ProjectSettingsProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const isAdmin = myRole === 'OWNER' || myRole === 'ADMIN';
  const isOwner = myRole === 'OWNER';

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('MEMBER');
  const [labelName, setLabelName] = useState('');
  const [labelColor, setLabelColor] = useState(LABEL_COLORS[6]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['project', project.id] });

  const invitations = useQuery({
    queryKey: ['invitations', project.id],
    queryFn: () => projectsService.invitations(project.id),
    enabled: isAdmin,
  });

  const invite = useMutation({
    mutationFn: () => projectsService.invite(project.id, inviteEmail.trim(), inviteRole),
    onSuccess: () => {
      setInviteEmail('');
      invitations.refetch();
      toast.success('Invitation sent');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const revokeInvite = useMutation({
    mutationFn: (invitationId: string) => projectsService.revokeInvitation(project.id, invitationId),
    onSuccess: () => invitations.refetch(),
  });

  const updateRole = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: ProjectRole }) =>
      projectsService.updateMemberRole(project.id, memberId, role),
    onSuccess: invalidate,
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const removeMember = useMutation({
    mutationFn: (memberId: string) => projectsService.removeMember(project.id, memberId),
    onSuccess: (_, memberId) => {
      if (memberId === userId) router.push('/projects');
      else invalidate();
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const createLabel = useMutation({
    mutationFn: () => projectsService.createLabel(project.id, labelName.trim(), labelColor),
    onSuccess: () => {
      setLabelName('');
      invalidate();
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  const deleteLabel = useMutation({
    mutationFn: (labelId: string) => projectsService.deleteLabel(project.id, labelId),
    onSuccess: invalidate,
  });

  const archive = useMutation({
    mutationFn: () =>
      project.isArchived ? projectsService.restore(project.id) : projectsService.archive(project.id),
    onSuccess: () => {
      invalidate();
      toast.success(project.isArchived ? 'Project restored' : 'Project archived');
    },
  });

  const removeProject = useMutation({
    mutationFn: () => projectsService.remove(project.id),
    onSuccess: () => {
      toast.success('Project deleted');
      router.push('/projects');
    },
    onError: (error) => toast.error(apiErrorMessage(error)),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Members */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Members ({project.members.length})</CardTitle>
          <CardDescription>Who has access and what they can do.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {project.members.map((member) => (
            <div key={member.id} className="flex items-center gap-3 rounded-md border p-2.5">
              <UserAvatar user={member.user} className="h-8 w-8" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {member.user.name}
                  {member.userId === userId && (
                    <span className="ml-1 text-xs text-muted-foreground">(you)</span>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">{member.user.email}</p>
              </div>
              {member.role === 'OWNER' ? (
                <Badge variant="secondary">Owner</Badge>
              ) : isAdmin ? (
                <>
                  <Select
                    value={member.role}
                    onValueChange={(role) =>
                      updateRole.mutate({ memberId: member.userId, role: role as ProjectRole })
                    }
                  >
                    <SelectTrigger className="h-7 w-28 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ADMIN">Admin</SelectItem>
                      <SelectItem value="MEMBER">Member</SelectItem>
                      <SelectItem value="VIEWER">Viewer</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remove member"
                    onClick={() => removeMember.mutate(member.userId)}
                  >
                    <UserMinus className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
                </>
              ) : (
                <Badge variant="outline">{member.role.toLowerCase()}</Badge>
              )}
            </div>
          ))}
          {!isOwner && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => userId && removeMember.mutate(userId)}
            >
              Leave project
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="space-y-6">
        {/* Invitations */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Invite people</CardTitle>
              <CardDescription>They&apos;ll get an email and an in-app invitation.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  type="email"
                  placeholder="teammate@company.com"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                />
                <Select value={inviteRole} onValueChange={setInviteRole}>
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ADMIN">Admin</SelectItem>
                    <SelectItem value="MEMBER">Member</SelectItem>
                    <SelectItem value="VIEWER">Viewer</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  onClick={() => invite.mutate()}
                  disabled={!inviteEmail.includes('@') || invite.isPending}
                >
                  <Mail className="h-4 w-4" /> Invite
                </Button>
              </div>
              {(invitations.data ?? []).map((invitation) => (
                <div key={invitation.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                  <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="flex-1 truncate">{invitation.email}</span>
                  <Badge variant="outline">{invitation.role.toLowerCase()}</Badge>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Revoke invitation"
                    onClick={() => revokeInvite.mutate(invitation.id)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Labels */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Labels</CardTitle>
            <CardDescription>Categorize tasks across the board.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {isAdmin && (
              <div className="flex gap-2">
                <Input
                  placeholder="Label name"
                  value={labelName}
                  onChange={(event) => setLabelName(event.target.value)}
                />
                <div className="flex items-center gap-1">
                  {LABEL_COLORS.map((color) => (
                    <button
                      key={color}
                      aria-label={`Pick color ${color}`}
                      className="h-5 w-5 rounded-full transition-transform hover:scale-110"
                      style={{
                        backgroundColor: color,
                        outline: labelColor === color ? `2px solid ${color}` : undefined,
                        outlineOffset: 2,
                      }}
                      onClick={() => setLabelColor(color)}
                    />
                  ))}
                </div>
                <Button
                  size="icon"
                  aria-label="Add label"
                  onClick={() => createLabel.mutate()}
                  disabled={!labelName.trim() || createLabel.isPending}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {(project.labels ?? []).map((label) => (
                <span
                  key={label.id}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium"
                  style={{ color: label.color, backgroundColor: `${label.color}1f` }}
                >
                  {label.name}
                  {isAdmin && (
                    <button aria-label={`Delete ${label.name}`} onClick={() => deleteLabel.mutate(label.id)}>
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
              {(project.labels ?? []).length === 0 && (
                <p className="text-xs text-muted-foreground">No labels yet.</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Danger zone */}
        {isAdmin && (
          <Card className="border-destructive/40">
            <CardHeader>
              <CardTitle className="text-sm text-destructive">Danger zone</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => archive.mutate()}>
                {project.isArchived ? 'Restore project' : 'Archive project'}
              </Button>
              {isOwner && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete "${project.name}" permanently? All tasks, files and messages will be lost.`,
                      )
                    ) {
                      removeProject.mutate();
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete project
                </Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
