import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AiService } from './ai.service';
import { GenerateDto } from './dto/ai.dto';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('status')
  @ApiOperation({ summary: 'Get the active AI provider and configuration status' })
  status() {
    return this.ai.status();
  }

  @Get('capabilities')
  @ApiOperation({ summary: 'List available AI capabilities' })
  capabilities() {
    return this.ai.capabilities();
  }

  @Post('generate')
  @Throttle({ medium: { ttl: 60_000, limit: 15 } })
  @ApiOperation({
    summary:
      'Run an AI capability (plan, sprint, readme, docs, changelog, summary, meeting notes, priorities, estimate, delays, question, test cases, commit message, release notes)',
  })
  generate(@CurrentUser() user: AuthUser, @Body() dto: GenerateDto) {
    return this.ai.generate(user.id, dto);
  }
}
