import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { AuthProvider } from '@prisma/client';
import { Profile, Strategy } from 'passport-github2';
import { OAuthProfile } from '../auth.service';

@Injectable()
export class GithubStrategy extends PassportStrategy(Strategy, 'github') {
  constructor(config: ConfigService) {
    super({
      clientID: config.get<string>('oauth.github.clientId') || 'unset',
      clientSecret: config.get<string>('oauth.github.clientSecret') || 'unset',
      callbackURL: `${config.getOrThrow<string>('app.apiUrl')}/api/v1/auth/github/callback`,
      // `repo` scope powers the GitHub integration (repos, commits, PRs, issues).
      scope: ['user:email', 'repo', 'read:user'],
    });
  }

  validate(accessToken: string, _refreshToken: string, profile: Profile): OAuthProfile {
    const emails = profile.emails as Array<{ value: string }> | undefined;
    return {
      provider: AuthProvider.GITHUB,
      providerAccountId: profile.id,
      email: emails?.[0]?.value ?? `${profile.username}@users.noreply.github.com`,
      name: profile.displayName || profile.username || 'Developer',
      avatarUrl: (profile.photos as Array<{ value: string }> | undefined)?.[0]?.value,
      username: profile.username,
      accessToken,
    };
  }
}
