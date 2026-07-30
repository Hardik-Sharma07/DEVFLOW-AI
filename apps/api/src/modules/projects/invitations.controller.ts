import { Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InvitationsService } from './invitations.service';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('projects')
@ApiBearerAuth()
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get('mine')
  @ApiOperation({ summary: 'List pending invitations for the current user' })
  mine(@CurrentUser() user: AuthUser) {
    return this.invitations.listMine(user.id);
  }

  @Get(':token')
  @ApiOperation({ summary: 'Preview an invitation by token' })
  preview(@Param('token') token: string) {
    return this.invitations.getByToken(token);
  }

  @Post(':token/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept an invitation' })
  accept(@CurrentUser() user: AuthUser, @Param('token') token: string) {
    return this.invitations.accept(token, user.id);
  }

  @Post(':token/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Decline an invitation' })
  async decline(@CurrentUser() user: AuthUser, @Param('token') token: string) {
    await this.invitations.decline(token, user.id);
    return { success: true };
  }
}
