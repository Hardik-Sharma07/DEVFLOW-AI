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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { InvitationsService } from './invitations.service';
import { ActivityService } from '../activity/activity.service';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import {
  CreateLabelDto,
  CreateProjectDto,
  InviteMemberDto,
  QueryProjectsDto,
  UpdateLabelDto,
  UpdateMemberRoleDto,
  UpdateProjectDto,
} from './dto/projects.dto';

@ApiTags('projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly invitations: InvitationsService,
    private readonly activity: ActivityService,
  ) {}

  @Get('templates')
  @ApiOperation({ summary: 'List built-in project templates' })
  templates() {
    return this.projects.getTemplates();
  }

  @Get()
  @ApiOperation({ summary: 'List projects for the current user (filter, sort, search)' })
  findAll(@CurrentUser() user: AuthUser, @Query() query: QueryProjectsDto) {
    return this.projects.findAll(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a project (optionally from a template)' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProjectDto) {
    return this.projects.create(user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a project with members, labels, sprints and repos' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.findOne(id, user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a project (admin+)' })
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateProjectDto) {
    return this.projects.update(id, user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a project (owner only)' })
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.projects.remove(id, user.id);
    return { success: true };
  }

  @Post(':id/archive')
  @ApiOperation({ summary: 'Archive a project' })
  archive(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.setArchived(id, user.id, true);
  }

  @Post(':id/restore')
  @ApiOperation({ summary: 'Restore an archived project' })
  restore(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.setArchived(id, user.id, false);
  }

  @Post(':id/favorite')
  @ApiOperation({ summary: 'Add project to favorites' })
  favorite(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.setFavorite(id, user.id, true);
  }

  @Delete(':id/favorite')
  @ApiOperation({ summary: 'Remove project from favorites' })
  unfavorite(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.setFavorite(id, user.id, false);
  }

  // ─────────────── Members ───────────────

  @Get(':id/members')
  @ApiOperation({ summary: 'List project members' })
  members(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.listMembers(id, user.id);
  }

  @Patch(':id/members/:userId')
  @ApiOperation({ summary: 'Change a member role (admin+)' })
  updateMemberRole(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('userId') memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.projects.updateMemberRole(id, user.id, memberId, dto.role);
  }

  @Delete(':id/members/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a member (admin+) or leave the project (self)' })
  async removeMember(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('userId') memberId: string,
  ) {
    await this.projects.removeMember(id, user.id, memberId);
    return { success: true };
  }

  // ─────────────── Invitations ───────────────

  @Post(':id/invitations')
  @ApiOperation({ summary: 'Invite someone by email (admin+)' })
  invite(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: InviteMemberDto) {
    return this.invitations.invite(id, user.id, dto.email, dto.role ?? 'MEMBER');
  }

  @Get(':id/invitations')
  @ApiOperation({ summary: 'List pending invitations (admin+)' })
  listInvitations(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.invitations.listForProject(id, user.id);
  }

  @Delete(':id/invitations/:invitationId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke a pending invitation (admin+)' })
  async revokeInvitation(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('invitationId') invitationId: string,
  ) {
    await this.invitations.revoke(id, invitationId, user.id);
    return { success: true };
  }

  // ─────────────── Labels ───────────────

  @Get(':id/labels')
  @ApiOperation({ summary: 'List labels for a project' })
  labels(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.projects.listLabels(id, user.id);
  }

  @Post(':id/labels')
  @ApiOperation({ summary: 'Create a label' })
  createLabel(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CreateLabelDto) {
    return this.projects.createLabel(id, user.id, dto);
  }

  @Patch(':id/labels/:labelId')
  @ApiOperation({ summary: 'Update a label' })
  updateLabel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('labelId') labelId: string,
    @Body() dto: UpdateLabelDto,
  ) {
    return this.projects.updateLabel(id, labelId, user.id, dto);
  }

  @Delete(':id/labels/:labelId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a label' })
  async removeLabel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('labelId') labelId: string,
  ) {
    await this.projects.removeLabel(id, labelId, user.id);
    return { success: true };
  }

  // ─────────────── Activity ───────────────

  @Get(':id/activity')
  @ApiOperation({ summary: 'Get the project activity feed' })
  async projectActivity(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query() pagination: PaginationDto,
  ) {
    await this.projects.assertRole(id, user.id);
    return this.activity.forProject(id, pagination);
  }
}
