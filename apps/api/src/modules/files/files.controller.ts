import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FilesService } from './files.service';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { MAX_FILE_SIZE } from './cloudinary.service';

@ApiTags('files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_SIZE } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a file (image, PDF, ZIP or video) to Cloudinary' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        projectId: { type: 'string' },
        taskId: { type: 'string' },
      },
    },
  })
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
    @Query('projectId') projectId?: string,
    @Query('taskId') taskId?: string,
  ) {
    if (!file) throw new BadRequestException('No file provided');
    return this.files.upload(user.id, file, { projectId, taskId });
  }

  @Get('project/:projectId')
  @ApiOperation({ summary: 'List files uploaded to a project' })
  listForProject(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Query() pagination: PaginationDto,
  ) {
    return this.files.listForProject(projectId, user.id, pagination);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a file' })
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.files.remove(id, user.id);
    return { success: true };
  }
}
