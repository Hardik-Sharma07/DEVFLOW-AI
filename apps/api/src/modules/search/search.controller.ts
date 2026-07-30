import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SearchService } from './search.service';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Global search across projects, tasks, comments and people' })
  @ApiQuery({ name: 'q', required: true })
  globalSearch(@CurrentUser() user: AuthUser, @Query('q') q = '') {
    return this.search.search(user.id, q);
  }
}
