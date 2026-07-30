import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CommentsService } from './comments.service';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateCommentDto, UpdateCommentDto } from './dto/comments.dto';

@ApiTags('comments')
@ApiBearerAuth()
@Controller()
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get('tasks/:taskId/comments')
  @ApiOperation({ summary: 'List comments (threaded) for a task' })
  list(@CurrentUser() user: AuthUser, @Param('taskId') taskId: string) {
    return this.comments.listForTask(taskId, user.id);
  }

  @Post('tasks/:taskId/comments')
  @ApiOperation({ summary: 'Add a comment with optional mentions' })
  create(
    @CurrentUser() user: AuthUser,
    @Param('taskId') taskId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.comments.create(taskId, user.id, dto);
  }

  @Patch('comments/:id')
  @ApiOperation({ summary: 'Edit a comment (author only)' })
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateCommentDto) {
    return this.comments.update(id, user.id, dto);
  }

  @Delete('comments/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a comment (author or project admin)' })
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.comments.remove(id, user.id);
    return { success: true };
  }
}
