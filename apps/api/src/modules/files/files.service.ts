import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityAction, File as FileModel, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CloudinaryService } from './cloudinary.service';
import { ActivityService } from '../activity/activity.service';
import { Paginated, paginate, PaginationDto } from '../../common/dto/pagination.dto';

const FILE_INCLUDE = {
  uploader: { select: { id: true, name: true, avatarUrl: true } },
} satisfies Prisma.FileInclude;

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly activity: ActivityService,
  ) {}

  async upload(
    userId: string,
    file: Express.Multer.File,
    options: { projectId?: string; taskId?: string },
  ): Promise<FileModel> {
    let projectId = options.projectId;
    if (options.taskId) {
      const task = await this.prisma.task.findUnique({
        where: { id: options.taskId },
        select: { projectId: true },
      });
      if (!task) throw new NotFoundException('Task not found');
      projectId = task.projectId;
    }
    if (projectId) await this.assertMember(projectId, userId);

    const asset = await this.cloudinary.upload(file, projectId ?? 'general');
    const created = await this.prisma.file.create({
      data: {
        name: file.originalname,
        url: asset.url,
        publicId: asset.publicId,
        mimeType: file.mimetype,
        size: asset.bytes,
        resourceType: asset.resourceType,
        uploaderId: userId,
        projectId,
        taskId: options.taskId,
      },
      include: FILE_INCLUDE,
    });

    if (projectId) {
      this.activity.log({
        userId,
        action: ActivityAction.FILE_UPLOADED,
        projectId,
        taskId: options.taskId,
        data: { fileName: file.originalname },
      });
    }
    return created;
  }

  async listForProject(
    projectId: string,
    userId: string,
    pagination: PaginationDto,
  ): Promise<Paginated<FileModel>> {
    await this.assertMember(projectId, userId);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.file.findMany({
        where: { projectId },
        include: FILE_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      this.prisma.file.count({ where: { projectId } }),
    ]);
    return paginate(items, total, pagination);
  }

  async remove(id: string, userId: string): Promise<void> {
    const file = await this.prisma.file.findUnique({ where: { id } });
    if (!file) throw new NotFoundException('File not found');
    if (file.uploaderId !== userId) {
      if (!file.projectId) throw new ForbiddenException('Only the uploader can delete this file');
      const membership = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: file.projectId, userId } },
      });
      if (!membership || !['OWNER', 'ADMIN'].includes(membership.role)) {
        throw new ForbiddenException('Only the uploader or a project admin can delete this file');
      }
    }
    await this.cloudinary.destroy(file.publicId, file.resourceType);
    await this.prisma.file.delete({ where: { id } });
  }

  private async assertMember(projectId: string, userId: string): Promise<void> {
    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });
    if (!membership) throw new ForbiddenException('You are not a member of this project');
  }
}
