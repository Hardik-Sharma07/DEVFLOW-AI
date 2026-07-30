import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { AuthProvider, AuthTokenType, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { addDays, addMinutes, generateToken, hashToken } from '../../common/utils/tokens.util';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface OAuthProfile {
  provider: AuthProvider;
  providerAccountId: string;
  email: string;
  name: string;
  avatarUrl?: string;
  username?: string;
  accessToken?: string;
}

export interface RequestMeta {
  userAgent?: string;
  ip?: string;
}

const BCRYPT_ROUNDS = 12;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  // ─────────────── Email / password ───────────────

  async register(
    name: string,
    email: string,
    password: string,
    meta: RequestMeta,
  ): Promise<{ user: SafeUser; tokens: TokenPair }> {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('An account with this email already exists');

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await this.prisma.user.create({
      data: { name, email, passwordHash },
    });

    await this.issueVerificationEmail(user);
    const tokens = await this.issueTokens(user, meta);
    return { user: this.sanitize(user), tokens };
  }

  async login(
    email: string,
    password: string,
    meta: RequestMeta,
  ): Promise<{ user: SafeUser; tokens: TokenPair }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.passwordHash) throw new UnauthorizedException('Invalid email or password');
    if (!user.isActive) throw new ForbiddenException('This account has been deactivated');

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid email or password');

    const tokens = await this.issueTokens(user, meta);
    return { user: this.sanitize(user), tokens };
  }

  // ─────────────── OAuth ───────────────

  /**
   * Finds or provisions a user for an OAuth identity. Accounts are linked by
   * verified email so a user signing in with Google and GitHub converges on
   * one identity.
   */
  async oauthLogin(profile: OAuthProfile, meta: RequestMeta): Promise<TokenPair> {
    const account = await this.prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
        },
      },
      include: { user: true },
    });

    let user: User;
    if (account) {
      user = account.user;
      await this.prisma.account.update({
        where: { id: account.id },
        data: { accessToken: profile.accessToken, username: profile.username },
      });
    } else {
      user = await this.prisma.user.upsert({
        where: { email: profile.email },
        create: {
          email: profile.email,
          name: profile.name,
          avatarUrl: profile.avatarUrl,
          emailVerified: true,
        },
        update: {
          emailVerified: true,
          avatarUrl: profile.avatarUrl ?? undefined,
        },
      });
      await this.prisma.account.upsert({
        where: { userId_provider: { userId: user.id, provider: profile.provider } },
        create: {
          userId: user.id,
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
          accessToken: profile.accessToken,
          username: profile.username,
        },
        update: {
          providerAccountId: profile.providerAccountId,
          accessToken: profile.accessToken,
          username: profile.username,
        },
      });
    }

    if (!user.isActive) throw new ForbiddenException('This account has been deactivated');
    return this.issueTokens(user, meta);
  }

  // ─────────────── Refresh rotation ───────────────

  async refresh(rawToken: string, meta: RequestMeta): Promise<TokenPair> {
    const tokenHash = hashToken(rawToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (!stored.user.isActive) throw new ForbiddenException('This account has been deactivated');

    // Rotate: revoke the old token, issue a fresh pair.
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    return this.issueTokens(stored.user, meta);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ─────────────── Email verification ───────────────

  async resendVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerified) throw new BadRequestException('Email is already verified');
    await this.issueVerificationEmail(user);
  }

  async verifyEmail(rawToken: string): Promise<void> {
    const record = await this.consumeToken(rawToken, AuthTokenType.EMAIL_VERIFICATION);
    await this.prisma.user.update({
      where: { id: record.userId },
      data: { emailVerified: true },
    });
  }

  // ─────────────── Password reset ───────────────

  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Do not reveal whether the email exists.
    if (!user?.passwordHash) return;

    const { token, hash } = generateToken();
    await this.prisma.authToken.create({
      data: {
        userId: user.id,
        type: AuthTokenType.PASSWORD_RESET,
        tokenHash: hash,
        expiresAt: addMinutes(new Date(), 30),
      },
    });
    await this.mail.sendPasswordResetEmail(user.email, user.name, token);
  }

  async resetPassword(rawToken: string, password: string): Promise<void> {
    const record = await this.consumeToken(rawToken, AuthTokenType.PASSWORD_RESET);
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    await this.prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });
    // Force re-login everywhere after a reset.
    await this.logoutAll(record.userId);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash) {
      const valid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!valid) throw new BadRequestException('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  }

  // ─────────────── Internals ───────────────

  async issueTokens(user: User, meta: RequestMeta): Promise<TokenPair> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role: user.role },
      {
        secret: this.config.getOrThrow<string>('jwt.accessSecret'),
        expiresIn: this.config.getOrThrow<string>('jwt.accessTtl') as JwtSignOptions['expiresIn'],
      },
    );

    const { token: refreshToken, hash } = generateToken(48);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        userAgent: meta.userAgent?.slice(0, 255),
        ip: meta.ip,
        expiresAt: addDays(new Date(), this.config.getOrThrow<number>('jwt.refreshTtlDays')),
      },
    });
    return { accessToken, refreshToken };
  }

  private async issueVerificationEmail(user: User): Promise<void> {
    const { token, hash } = generateToken();
    await this.prisma.authToken.create({
      data: {
        userId: user.id,
        type: AuthTokenType.EMAIL_VERIFICATION,
        tokenHash: hash,
        expiresAt: addDays(new Date(), 1),
      },
    });
    await this.mail.sendVerificationEmail(user.email, user.name, token);
  }

  private async consumeToken(rawToken: string, type: AuthTokenType) {
    const record = await this.prisma.authToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!record || record.type !== type || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('This link is invalid or has expired');
    }
    await this.prisma.authToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    return record;
  }

  sanitize(user: User): SafeUser {
    const { passwordHash: _passwordHash, ...safe } = user;
    return safe;
  }
}

export type SafeUser = Omit<User, 'passwordHash'>;
