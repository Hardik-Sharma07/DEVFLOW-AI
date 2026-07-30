import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { AiCapability } from '../ai-prompts';

export class GenerateDto {
  @ApiProperty({ enum: AiCapability, example: AiCapability.PLAN })
  @IsEnum(AiCapability)
  type!: AiCapability;

  @ApiPropertyOptional({ description: 'Project to ground the generation in' })
  @IsOptional()
  @IsString()
  projectId?: string;

  @ApiPropertyOptional({
    description: 'Free-form input: question, meeting notes, diff, sprint goal…',
  })
  @IsOptional()
  @IsString()
  @MaxLength(24000)
  input?: string;

  @ApiPropertyOptional({
    description:
      'For "sprint": persist the generated sprint & tasks. For "priorities": apply suggested priorities.',
  })
  @IsOptional()
  @IsBoolean()
  apply?: boolean;
}
