import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { hashToken } from '../../common/utils/tokens.util';

describe('AuthService', () => {
  let service: AuthService;

  const prisma = {
    user: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
    },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    authToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    account: {
      findUnique: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
    },
  };

  const mail = {
    sendVerificationEmail: jest.fn(),
    sendPasswordResetEmail: jest.fn(),
  };

  const config = {
    getOrThrow: jest.fn((key: string) => {
      const values: Record<string, unknown> = {
        'jwt.accessSecret': 'test-secret',
        'jwt.accessTtl': '15m',
        'jwt.refreshTtlDays': 30,
      };
      return values[key];
    }),
  };

  const baseUser = {
    id: 'user-1',
    email: 'ada@devflow.ai',
    name: 'Ada',
    role: 'USER',
    isActive: true,
    emailVerified: false,
    passwordHash: '',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        JwtService,
        { provide: PrismaService, useValue: prisma },
        { provide: MailService, useValue: mail },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  describe('register', () => {
    it('rejects duplicate emails with 409', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser);
      await expect(
        service.register('Ada', 'ada@devflow.ai', 'Password123', {}),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('hashes the password, sends verification email and returns tokens', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(async ({ data }: any) => ({ ...baseUser, ...data }));
      prisma.authToken.create.mockResolvedValue({});
      prisma.refreshToken.create.mockResolvedValue({});

      const result = await service.register('Ada', 'ada@devflow.ai', 'Password123', {});

      const createdWith = prisma.user.create.mock.calls[0][0].data;
      expect(createdWith.passwordHash).not.toEqual('Password123');
      expect(await bcrypt.compare('Password123', createdWith.passwordHash)).toBe(true);
      expect(mail.sendVerificationEmail).toHaveBeenCalledTimes(1);
      expect(result.tokens.accessToken).toBeTruthy();
      expect(result.tokens.refreshToken).toBeTruthy();
      expect((result.user as any).passwordHash).toBeUndefined();
    });
  });

  describe('login', () => {
    it('rejects unknown emails without leaking existence', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.login('ghost@devflow.ai', 'x', {})).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('rejects wrong passwords', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...baseUser,
        passwordHash: await bcrypt.hash('Correct123', 4),
      });
      await expect(service.login('ada@devflow.ai', 'Wrong123', {})).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('returns a token pair for valid credentials', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...baseUser,
        passwordHash: await bcrypt.hash('Correct123', 4),
      });
      prisma.refreshToken.create.mockResolvedValue({});
      const result = await service.login('ada@devflow.ai', 'Correct123', {});
      expect(result.tokens.accessToken).toBeTruthy();
      // Refresh token is stored hashed, never in plaintext.
      const stored = prisma.refreshToken.create.mock.calls[0][0].data;
      expect(stored.tokenHash).toEqual(hashToken(result.tokens.refreshToken));
    });
  });

  describe('refresh', () => {
    it('rejects revoked tokens', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 'rt-1',
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 1000),
        user: baseUser,
      });
      await expect(service.refresh('raw', {})).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rotates valid tokens (old token revoked, new pair issued)', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 'rt-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 100_000),
        user: baseUser,
      });
      prisma.refreshToken.update.mockResolvedValue({});
      prisma.refreshToken.create.mockResolvedValue({});

      const tokens = await service.refresh('raw', {});
      expect(prisma.refreshToken.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { revokedAt: expect.any(Date) } }),
      );
      expect(tokens.refreshToken).toBeTruthy();
    });
  });
});
