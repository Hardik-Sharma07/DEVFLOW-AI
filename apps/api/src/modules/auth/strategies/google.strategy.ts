import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { AuthProvider } from '@prisma/client';
import { Profile, Strategy } from 'passport-google-oauth20';
import { OAuthProfile } from '../auth.service';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(config: ConfigService) {
    super({
      clientID: config.get<string>('oauth.google.clientId') || 'unset',
      clientSecret: config.get<string>('oauth.google.clientSecret') || 'unset',
      callbackURL: `${config.getOrThrow<string>('app.apiUrl')}/api/v1/auth/google/callback`,
      scope: ['email', 'profile'],
    });
  }

  validate(_accessToken: string, _refreshToken: string, profile: Profile): OAuthProfile {
    return {
      provider: AuthProvider.GOOGLE,
      providerAccountId: profile.id,
      email: profile.emails?.[0]?.value ?? '',
      name: profile.displayName || profile.emails?.[0]?.value?.split('@')[0] || 'User',
      avatarUrl: profile.photos?.[0]?.value,
    };
  }
}
