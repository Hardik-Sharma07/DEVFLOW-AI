import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { CloudinaryService } from '../files/cloudinary.service';
import { UpdateProfileDto } from './dto/users.dto';

const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  username: true,
  email: true,
  avatarUrl: true,
  bio: true,
  role: true,
  emailVerified: true,
  lastSeenAt: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async findMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...PUBLIC_USER_SELECT,
        accounts: { select: { provider: true, username: true } },
        _count: {
          select: {
            memberships: true,
            assignedTasks: { where: { status: { not: 'COMPLETED' } } },
            notifications: { where: { read: false } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    const hasPassword = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    return { ...user, hasPassword: Boolean(hasPassword?.passwordHash) };
  }

  async findPublicProfile(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: PUBLIC_USER_SELECT,
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (dto.username) {
      const taken = await this.prisma.user.findFirst({
        where: { username: dto.username, id: { not: userId } },
        select: { id: true },
      });
      if (taken) throw new BadRequestException('This username is already taken');
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: PUBLIC_USER_SELECT,
    });
  }

  async uploadAvatar(userId: string, file: Express.Multer.File) {
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('Avatar must be an image');
    }
    const asset = await this.cloudinary.upload(file, `avatars/${userId}`);
    return this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: asset.url },
      select: PUBLIC_USER_SELECT,
    });
  }

  /**
   * Hard-deletes the account. Owned projects cascade; authored content in
   * other people's projects cascades through relational constraints.
   */
  async deleteAccount(userId: string, password?: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash) {
      if (!password) throw new BadRequestException('Password confirmation is required');
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) throw new BadRequestException('Incorrect password');
    }
    await this.prisma.user.delete({ where: { id: userId } });
  }
}
