import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class SendMessageDto {
  @ApiProperty({ description: 'Message body (emoji & markdown friendly)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  body!: string;

  @ApiPropertyOptional({ description: 'Attached image URL (from /files/upload)' })
  @IsOptional()
  @IsUrl()
  imageUrl?: string;
}

export class ReactDto {
  @ApiProperty({ example: '🔥' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  emoji!: string;
}

export class ChatCursorDto {
  @ApiPropertyOptional({ description: 'Return messages created before this message id' })
  @IsOptional()
  @IsString()
  cursor?: string;
}
