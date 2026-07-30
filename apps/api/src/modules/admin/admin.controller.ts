import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiQuery, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { AdminService } from './admin.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

class AdminUpdateUserDto {
  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ description: 'Deactivate/reactivate the account' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@ApiTags('admin')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Platform-wide stats & signup growth (admin)' })
  stats() {
    return this.admin.stats();
  }

  @Get('users')
  @ApiOperation({ summary: 'List all users (admin)' })
  @ApiQuery({ name: 'search', required: false })
  users(@Query() pagination: PaginationDto, @Query('search') search?: string) {
    return this.admin.listUsers(pagination, search);
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Update a user role or active status (admin)' })
  updateUser(
    @CurrentUser() admin: AuthUser,
    @Param('id') id: string,
    @Body() dto: AdminUpdateUserDto,
  ) {
    return this.admin.updateUser(admin.id, id, dto);
  }

  @Delete('users/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a user account (admin)' })
  async deleteUser(@CurrentUser() admin: AuthUser, @Param('id') id: string) {
    await this.admin.deleteUser(admin.id, id);
    return { success: true };
  }

  @Get('projects')
  @ApiOperation({ summary: 'List all projects (admin)' })
  @ApiQuery({ name: 'search', required: false })
  projects(@Query() pagination: PaginationDto, @Query('search') search?: string) {
    return this.admin.listProjects(pagination, search);
  }

  @Delete('projects/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete any project (admin)' })
  async deleteProject(@Param('id') id: string) {
    await this.admin.deleteProject(id);
    return { success: true };
  }

  @Get('logs')
  @ApiOperation({ summary: 'Platform-wide activity logs (admin)' })
  logs(@Query() pagination: PaginationDto) {
    return this.admin.logs(pagination);
  }
}
