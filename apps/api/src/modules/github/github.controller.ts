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
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { GithubService } from './github.service';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

class ConnectRepoDto {
  @ApiProperty({ example: 'vercel' })
  @IsString()
  @IsNotEmpty()
  owner!: string;

  @ApiProperty({ example: 'next.js' })
  @IsString()
  @IsNotEmpty()
  name!: string;
}

@ApiTags('github')
@ApiBearerAuth()
@Controller('github')
export class GithubController {
  constructor(private readonly github: GithubService) {}

  @Get('status')
  @ApiOperation({ summary: 'Check whether the current user has GitHub connected' })
  status(@CurrentUser() user: AuthUser) {
    return this.github.status(user.id);
  }

  @Get('repos')
  @ApiOperation({ summary: "List the user's GitHub repositories" })
  @ApiQuery({ name: 'page', required: false })
  repos(@CurrentUser() user: AuthUser, @Query('page') page?: string) {
    return this.github.listRepos(user.id, page ? parseInt(page, 10) : 1);
  }

  @Get('projects/:projectId/repos')
  @ApiOperation({ summary: 'List repositories connected to a project' })
  connected(@CurrentUser() user: AuthUser, @Param('projectId') projectId: string) {
    return this.github.listConnected(projectId, user.id);
  }

  @Post('projects/:projectId/repos')
  @ApiOperation({ summary: 'Connect a GitHub repository to a project (admin+)' })
  connect(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Body() dto: ConnectRepoDto,
  ) {
    return this.github.connectRepo(projectId, user.id, dto.owner, dto.name);
  }

  @Delete('projects/:projectId/repos/:repoId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Disconnect a repository from a project (admin+)' })
  async disconnect(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Param('repoId') repoId: string,
  ) {
    await this.github.disconnectRepo(projectId, repoId, user.id);
    return { success: true };
  }

  @Get('repos/:owner/:repo/commits')
  @ApiOperation({ summary: 'List recent commits' })
  @ApiQuery({ name: 'page', required: false })
  commits(
    @CurrentUser() user: AuthUser,
    @Param('owner') owner: string,
    @Param('repo') repo: string,
    @Query('page') page?: string,
  ) {
    return this.github.commits(user.id, owner, repo, page ? parseInt(page, 10) : 1);
  }

  @Get('repos/:owner/:repo/pulls')
  @ApiOperation({ summary: 'List pull requests' })
  @ApiQuery({ name: 'state', required: false, enum: ['open', 'closed', 'all'] })
  pulls(
    @CurrentUser() user: AuthUser,
    @Param('owner') owner: string,
    @Param('repo') repo: string,
    @Query('state') state?: string,
  ) {
    return this.github.pullRequests(user.id, owner, repo, state ?? 'open');
  }

  @Get('repos/:owner/:repo/issues')
  @ApiOperation({ summary: 'List issues' })
  @ApiQuery({ name: 'state', required: false, enum: ['open', 'closed', 'all'] })
  issues(
    @CurrentUser() user: AuthUser,
    @Param('owner') owner: string,
    @Param('repo') repo: string,
    @Query('state') state?: string,
  ) {
    return this.github.issues(user.id, owner, repo, state ?? 'open');
  }

  @Get('repos/:owner/:repo/activity')
  @ApiOperation({ summary: '52-week commit activity (contribution graph data)' })
  activity(
    @CurrentUser() user: AuthUser,
    @Param('owner') owner: string,
    @Param('repo') repo: string,
  ) {
    return this.github.commitActivity(user.id, owner, repo);
  }
}
