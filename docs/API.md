# API Reference

Base URL: `{API_URL}/api/v1` · Interactive docs: **`{API_URL}/api/docs`** (Swagger UI)

## Conventions

- **Auth**: `Authorization: Bearer <accessToken>` on every endpoint unless marked *public*.
- **Pagination**: `?page=1&limit=20` → `{ items: [...], meta: { total, page, limit, pages } }`.
- **Errors**: standard HTTP codes with `{ statusCode, message, error }` bodies.
  Validation failures return `400` with an array of messages.
- **Rate limits**: global 120 req/min per IP; stricter limits on auth (5–10/min) and AI (15/min).

## Auth (public unless noted)

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register` | Create account → user + token pair |
| POST | `/auth/login` | Email/password sign-in → user + token pair |
| POST | `/auth/refresh` | Rotate refresh token (body or `df_refresh` cookie) |
| POST | `/auth/logout` | Revoke current refresh token |
| POST | `/auth/logout-all` | 🔒 Revoke all sessions |
| GET | `/auth/me` | 🔒 Current profile |
| POST | `/auth/verify-email` | Verify email with one-time token |
| POST | `/auth/resend-verification` | 🔒 Resend verification email |
| POST | `/auth/forgot-password` | Request reset email (never reveals existence) |
| POST | `/auth/reset-password` | Set new password with one-time token |
| POST | `/auth/change-password` | 🔒 Change password |
| GET | `/auth/google` · `/auth/google/callback` | Google OAuth flow |
| GET | `/auth/github` · `/auth/github/callback` | GitHub OAuth flow (repo scope) |

## Users

| Method | Path | Description |
| --- | --- | --- |
| GET | `/users/me` | Profile with workspace stats |
| PATCH | `/users/me` | Update name / username / bio |
| POST | `/users/me/avatar` | Upload avatar (multipart `file`) |
| GET | `/users/me/activity` | Personal activity feed (paginated) |
| DELETE | `/users/me` | Delete account (password confirmation) |
| GET | `/users/:id` | Public profile |

## Projects

| Method | Path | Description |
| --- | --- | --- |
| GET | `/projects/templates` | Built-in templates |
| GET | `/projects` | List with `search, status, priority, tag, sort, order, favorites, archived` filters |
| POST | `/projects` | Create (optionally `templateKey`) |
| GET/PATCH/DELETE | `/projects/:id` | Read / update (admin+) / delete (owner) |
| POST | `/projects/:id/archive` · `/restore` | Archive lifecycle |
| POST/DELETE | `/projects/:id/favorite` | Toggle favorite |
| GET | `/projects/:id/members` | Members |
| PATCH/DELETE | `/projects/:id/members/:userId` | Change role / remove (or leave) |
| POST/GET | `/projects/:id/invitations` | Invite by email / list pending (admin+) |
| DELETE | `/projects/:id/invitations/:invitationId` | Revoke |
| GET | `/invitations/mine` | My pending invitations |
| GET/POST | `/invitations/:token` (+`/accept`, `/decline`) | Invitation flow |
| GET/POST | `/projects/:id/labels` | Labels |
| PATCH/DELETE | `/projects/:id/labels/:labelId` | Manage label |
| GET | `/projects/:id/activity` | Project activity feed |

## Tasks & Kanban

| Method | Path | Description |
| --- | --- | --- |
| GET | `/projects/:projectId/board` | Board grouped by column |
| GET | `/projects/:projectId/tasks` | Filterable/sortable/paginated list |
| POST | `/projects/:projectId/tasks` | Create task or subtask (`parentId`) |
| GET | `/tasks/mine` | My assigned tasks across projects |
| GET | `/tasks/:id` | Detail: subtasks, attachments, sprint, activity |
| PATCH | `/tasks/:id` | Update fields, assignee, `labelIds` |
| PATCH | `/tasks/:id/move` | `{ status, afterId?, beforeId? }` — fractional reposition |
| DELETE | `/tasks/:id` | Delete |

## Comments

| Method | Path | Description |
| --- | --- | --- |
| GET/POST | `/tasks/:taskId/comments` | Threaded list / create with `mentions[]` |
| PATCH/DELETE | `/comments/:id` | Edit (author) / delete (author or project admin) |

## Chat

| Method | Path | Description |
| --- | --- | --- |
| GET | `/projects/:projectId/messages` | Cursor-paginated history + read receipts |
| POST | `/projects/:projectId/messages` | Send `{ body, imageUrl? }` |
| POST | `/projects/:projectId/messages/read` | Advance read cursor (seen status) |
| POST | `/messages/:id/reactions` | Toggle emoji reaction |
| DELETE | `/messages/:id` | Delete own message |

## Notifications

| Method | Path | Description |
| --- | --- | --- |
| GET | `/notifications` (`?unread=true`) | List |
| GET | `/notifications/unread-count` | Badge count |
| PATCH | `/notifications/:id/read` · `/notifications/read-all` | Mark read |
| DELETE | `/notifications/:id` | Delete |

## Files

| Method | Path | Description |
| --- | --- | --- |
| POST | `/files/upload?projectId=&taskId=` | Multipart upload → Cloudinary (image/video/pdf/zip, 25 MB) |
| GET | `/files/project/:projectId` | Project files (paginated) |
| DELETE | `/files/:id` | Delete (uploader or project admin) |

## AI

| Method | Path | Description |
| --- | --- | --- |
| GET | `/ai/status` | Active provider + configured flag |
| GET | `/ai/capabilities` | Capability list |
| POST | `/ai/generate` | `{ type, projectId?, input?, apply? }` — `apply` persists sprints / priorities |

Types: `plan, sprint, readme, documentation, changelog, summary, meeting_notes,
priorities, estimate, delays, question, test_cases, commit_message, release_notes`.

## GitHub

| Method | Path | Description |
| --- | --- | --- |
| GET | `/github/status` | Connection status |
| GET | `/github/repos` | User repositories |
| GET/POST | `/github/projects/:projectId/repos` | Connected repos / connect (admin+) |
| DELETE | `/github/projects/:projectId/repos/:repoId` | Disconnect |
| GET | `/github/repos/:owner/:repo/commits` | Commits (paginated) |
| GET | `/github/repos/:owner/:repo/pulls?state=` | Pull requests |
| GET | `/github/repos/:owner/:repo/issues?state=` | Issues |
| GET | `/github/repos/:owner/:repo/activity` | 52-week commit activity |

## Analytics & Search

| Method | Path | Description |
| --- | --- | --- |
| GET | `/analytics/overview?projectId=` | Totals, activity series, burn-down, velocity, productivity, completion, insights |
| GET | `/search?q=` | Global search: projects, tasks, comments, people |

## Admin (requires `ADMIN` role)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/admin/stats` | Platform stats + signup series |
| GET/PATCH/DELETE | `/admin/users(/:id)` | Manage users, roles, active status |
| GET/DELETE | `/admin/projects(/:id)` | Manage projects |
| GET | `/admin/logs` | Platform-wide activity logs |

## Websocket events (Socket.io)

Connect to the API origin with `auth: { token: <accessToken> }`.

**Client → server**: `project:join`, `project:leave`, `chat:typing`

**Server → client**: `task:created|updated|moved|deleted`, `comment:created`,
`notification:new`, `chat:message|typing|read|reaction|deleted`, `presence:update`,
`member:joined|updated|removed`, `project:updated`
