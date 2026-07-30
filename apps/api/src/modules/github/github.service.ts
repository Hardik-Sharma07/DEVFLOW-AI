import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActivityAction, AuthProvider, ProjectRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ActivityService } from '../activity/activity.service';
import { ProjectsService } from '../projects/projects.service';

const GITHUB_API = 'https://api.github.com';
const CACHE_TTL = 120; // seconds

interface GithubRepoResponse {
  id: number;
  name: string;
  full_name: string;
  owner: { login: string };
  private: boolean;
  html_url: string;
  description: string | null;
  default_branch: string;
  language: string | null;
  stargazers_count: number;
  updated_at: string;
  open_issues_count: number;
  forks_count: number;
}

/**
 * GitHub REST integration backed by the user's own OAuth token (stored on
 * their linked Account). Responses are cached briefly in Redis to respect
 * GitHub rate limits at scale.
 */
@Injectable()
export class GithubService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly activity: ActivityService,
    private readonly projects: ProjectsService,
  ) {}

  async status(userId: string) {
    const account = await this.prisma.account.findUnique({
      where: { userId_provider: { userId, provider: AuthProvider.GITHUB } },
      select: { username: true, accessToken: true },
    });
    return {
      connected: Boolean(account?.accessToken),
      username: account?.username ?? null,
    };
  }

  async listRepos(userId: string, page = 1) {
    const token = await this.tokenFor(userId);
    return this.request<GithubRepoResponse[]>(
      token,
      `/user/repos?sort=updated&per_page=30&page=${page}&affiliation=owner,collaborator,organization_member`,
      `gh:repos:${userId}:${page}`,
    ).then((repos) =>
      repos.map((repo) => ({
        githubId: repo.id,
        owner: repo.owner.login,
        name: repo.name,
        fullName: repo.full_name,
        description: repo.description,
        url: repo.html_url,
        isPrivate: repo.private,
        defaultBranch: repo.default_branch,
        language: repo.language,
        stars: repo.stargazers_count,
        openIssues: repo.open_issues_count,
        forks: repo.forks_count,
        updatedAt: repo.updated_at,
      })),
    );
  }

  async connectRepo(projectId: string, userId: string, owner: string, name: string) {
    await this.projects.assertRole(projectId, userId, ProjectRole.ADMIN);
    const token = await this.tokenFor(userId);
    const repo = await this.request<GithubRepoResponse>(token, `/repos/${owner}/${name}`);

    const connected = await this.prisma.githubRepository.upsert({
      where: { projectId_githubId: { projectId, githubId: repo.id } },
      create: {
        projectId,
        githubId: repo.id,
        owner: repo.owner.login,
        name: repo.name,
        fullName: repo.full_name,
        description: repo.description,
        url: repo.html_url,
        isPrivate: repo.private,
        defaultBranch: repo.default_branch,
        language: repo.language,
        stars: repo.stargazers_count,
        connectedById: userId,
      },
      update: {
        description: repo.description,
        stars: repo.stargazers_count,
        language: repo.language,
        defaultBranch: repo.default_branch,
      },
    });

    this.activity.log({
      userId,
      action: ActivityAction.REPO_CONNECTED,
      projectId,
      data: { fullName: repo.full_name },
    });
    return connected;
  }

  async disconnectRepo(projectId: string, repoId: string, userId: string): Promise<void> {
    await this.projects.assertRole(projectId, userId, ProjectRole.ADMIN);
    await this.prisma.githubRepository.deleteMany({ where: { id: repoId, projectId } });
  }

  async listConnected(projectId: string, userId: string) {
    await this.projects.assertRole(projectId, userId);
    return this.prisma.githubRepository.findMany({
      where: { projectId },
      include: { connectedBy: { select: { id: true, name: true, avatarUrl: true } } },
    });
  }

  async commits(userId: string, owner: string, repo: string, page = 1) {
    const token = await this.tokenFor(userId);
    const commits = await this.request<
      Array<{
        sha: string;
        html_url: string;
        commit: { message: string; author: { name: string; date: string } };
        author: { login: string; avatar_url: string } | null;
      }>
    >(token, `/repos/${owner}/${repo}/commits?per_page=30&page=${page}`, `gh:commits:${owner}/${repo}:${page}`);
    return commits.map((c) => ({
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      message: c.commit.message.split('\n')[0],
      url: c.html_url,
      authorName: c.author?.login ?? c.commit.author.name,
      authorAvatar: c.author?.avatar_url ?? null,
      date: c.commit.author.date,
    }));
  }

  async pullRequests(userId: string, owner: string, repo: string, state = 'open') {
    const token = await this.tokenFor(userId);
    const pulls = await this.request<
      Array<{
        number: number;
        title: string;
        state: string;
        html_url: string;
        draft: boolean;
        user: { login: string; avatar_url: string };
        created_at: string;
        merged_at: string | null;
        head: { ref: string };
        base: { ref: string };
      }>
    >(token, `/repos/${owner}/${repo}/pulls?state=${state}&per_page=30`, `gh:pulls:${owner}/${repo}:${state}`);
    return pulls.map((pr) => ({
      number: pr.number,
      title: pr.title,
      state: pr.merged_at ? 'merged' : pr.state,
      draft: pr.draft,
      url: pr.html_url,
      author: pr.user.login,
      authorAvatar: pr.user.avatar_url,
      createdAt: pr.created_at,
      sourceBranch: pr.head.ref,
      targetBranch: pr.base.ref,
    }));
  }

  async issues(userId: string, owner: string, repo: string, state = 'open') {
    const token = await this.tokenFor(userId);
    const issues = await this.request<
      Array<{
        number: number;
        title: string;
        state: string;
        html_url: string;
        user: { login: string; avatar_url: string };
        labels: Array<{ name: string; color: string }>;
        comments: number;
        created_at: string;
        pull_request?: unknown;
      }>
    >(token, `/repos/${owner}/${repo}/issues?state=${state}&per_page=50`, `gh:issues:${owner}/${repo}:${state}`);
    return issues
      .filter((issue) => !issue.pull_request)
      .map((issue) => ({
        number: issue.number,
        title: issue.title,
        state: issue.state,
        url: issue.html_url,
        author: issue.user.login,
        authorAvatar: issue.user.avatar_url,
        labels: issue.labels.map((l) => ({ name: l.name, color: `#${l.color}` })),
        comments: issue.comments,
        createdAt: issue.created_at,
      }));
  }

  /** 52-week commit activity powering the contribution graph. */
  async commitActivity(userId: string, owner: string, repo: string) {
    const token = await this.tokenFor(userId);
    const cacheKey = `gh:activity:${owner}/${repo}`;
    const cached = await this.redis.get<unknown>(cacheKey);
    if (cached) return cached;

    const response = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/stats/commit_activity`, {
      headers: this.headers(token),
    });
    // GitHub returns 202 while it computes stats in the background.
    if (response.status === 202) return { computing: true, weeks: [] };
    if (!response.ok) throw new BadGatewayException(`GitHub error: ${response.status}`);

    const weeks = (await response.json()) as Array<{ week: number; total: number; days: number[] }>;
    const result = {
      computing: false,
      weeks: (Array.isArray(weeks) ? weeks : []).map((w) => ({
        weekStart: new Date(w.week * 1000).toISOString().slice(0, 10),
        total: w.total,
        days: w.days,
      })),
    };
    await this.redis.set(cacheKey, result, 3600);
    return result;
  }

  // ─────────────── Internals ───────────────

  private async tokenFor(userId: string): Promise<string> {
    const account = await this.prisma.account.findUnique({
      where: { userId_provider: { userId, provider: AuthProvider.GITHUB } },
      select: { accessToken: true },
    });
    if (!account?.accessToken) {
      throw new BadRequestException('GitHub is not connected — sign in with GitHub first');
    }
    return account.accessToken;
  }

  private headers(token: string): Record<string, string> {
    return {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'devflow-ai',
    };
  }

  private async request<T>(token: string, path: string, cacheKey?: string): Promise<T> {
    if (cacheKey) {
      const cached = await this.redis.get<T>(cacheKey);
      if (cached) return cached;
    }
    const response = await fetch(`${GITHUB_API}${path}`, { headers: this.headers(token) });
    if (response.status === 404) throw new NotFoundException('GitHub resource not found');
    if (response.status === 401 || response.status === 403) {
      throw new BadRequestException('GitHub token is invalid or expired — reconnect GitHub');
    }
    if (!response.ok) throw new BadGatewayException(`GitHub error: ${response.status}`);
    const data = (await response.json()) as T;
    if (cacheKey) await this.redis.set(cacheKey, data, CACHE_TTL);
    return data;
  }
}
