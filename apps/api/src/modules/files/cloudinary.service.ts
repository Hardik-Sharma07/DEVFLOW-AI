import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UploadApiResponse, v2 as cloudinary } from 'cloudinary';

export interface UploadedAsset {
  url: string;
  publicId: string;
  resourceType: string;
  bytes: number;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const RAW_TYPES = [
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
  'text/markdown',
  'application/json',
];

export const ALLOWED_MIME_TYPES = [...IMAGE_TYPES, ...VIDEO_TYPES, ...RAW_TYPES];
export const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);
  private readonly enabled: boolean;

  constructor(config: ConfigService) {
    const cloudName = config.get<string>('cloudinary.cloudName');
    const apiKey = config.get<string>('cloudinary.apiKey');
    const apiSecret = config.get<string>('cloudinary.apiSecret');
    this.enabled = Boolean(cloudName && apiKey && apiSecret);
    if (this.enabled) {
      cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
    } else {
      this.logger.warn('Cloudinary is not configured — file uploads are disabled');
    }
  }

  private resourceTypeFor(mimeType: string): 'image' | 'video' | 'raw' {
    if (IMAGE_TYPES.includes(mimeType)) return 'image';
    if (VIDEO_TYPES.includes(mimeType)) return 'video';
    return 'raw';
  }

  async upload(file: Express.Multer.File, folder: string): Promise<UploadedAsset> {
    if (!this.enabled) {
      throw new BadRequestException('File storage is not configured on this server');
    }
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(`Unsupported file type: ${file.mimetype}`);
    }
    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException('File exceeds the 25 MB limit');
    }

    const resourceType = this.resourceTypeFor(file.mimetype);
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `devflow/${folder}`, resource_type: resourceType },
        (error, response) => {
          if (error || !response) reject(error ?? new Error('Empty Cloudinary response'));
          else resolve(response);
        },
      );
      stream.end(file.buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      resourceType,
      bytes: result.bytes,
    };
  }

  async destroy(publicId: string, resourceType: string): Promise<void> {
    if (!this.enabled) return;
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
    } catch (err) {
      this.logger.warn(`Failed to delete Cloudinary asset ${publicId}: ${(err as Error).message}`);
    }
  }
}
