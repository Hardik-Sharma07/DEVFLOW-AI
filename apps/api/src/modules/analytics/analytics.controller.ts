import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({
    summary:
      'Dashboard analytics: totals, weekly/monthly activity, burn-down, velocity, team productivity, completion & insights',
  })
  @ApiQuery({ name: 'projectId', required: false })
  overview(@CurrentUser() user: AuthUser, @Query('projectId') projectId?: string) {
    return this.analytics.overview(user.id, projectId || undefined);
  }
}
