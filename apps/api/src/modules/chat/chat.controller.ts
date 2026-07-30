import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ChatService } from './chat.service';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { ChatCursorDto, ReactDto, SendMessageDto } from './dto/chat.dto';

@ApiTags('chat')
@ApiBearerAuth()
@Controller()
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('projects/:projectId/messages')
  @ApiOperation({ summary: 'Get chat history (cursor-paginated) with read receipts' })
  history(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Query() dto: ChatCursorDto,
  ) {
    return this.chat.history(projectId, user.id, dto);
  }

  @Post('projects/:projectId/messages')
  @ApiOperation({ summary: 'Send a chat message (text and/or image)' })
  send(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.chat.send(projectId, user.id, dto);
  }

  @Post('projects/:projectId/messages/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark the channel as read (seen status)' })
  markRead(@CurrentUser() user: AuthUser, @Param('projectId') projectId: string) {
    return this.chat.markRead(projectId, user.id);
  }

  @Post('messages/:id/reactions')
  @ApiOperation({ summary: 'Toggle an emoji reaction on a message' })
  react(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReactDto) {
    return this.chat.react(id, user.id, dto.emoji);
  }

  @Delete('messages/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a chat message (author only)' })
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.chat.remove(id, user.id);
    return { success: true };
  }
}
