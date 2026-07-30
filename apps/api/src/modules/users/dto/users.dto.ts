import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Ada Lovelace' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ example: 'ada' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Matches(/^[a-z0-9_-]+$/, {
    message: 'Username may only contain lowercase letters, numbers, hyphens and underscores',
  })
  username?: string;

  @ApiPropertyOptional({ example: 'Building compilers before it was cool.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  bio?: string;
}

export class DeleteAccountDto {
  @ApiPropertyOptional({ description: 'Current password (required for password accounts)' })
  @IsOptional()
  @IsString()
  password?: string;
}
