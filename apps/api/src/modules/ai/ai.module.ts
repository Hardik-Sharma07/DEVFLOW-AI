import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiContextBuilder } from './ai-context.builder';
import { AI_PROVIDER } from './providers/ai-provider.interface';
import { OpenAiProvider } from './providers/openai.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { ProjectsModule } from '../projects/projects.module';

@Module({
  imports: [ProjectsModule],
  controllers: [AiController],
  providers: [
    AiService,
    AiContextBuilder,
    OpenAiProvider,
    GeminiProvider,
    {
      provide: AI_PROVIDER,
      inject: [ConfigService, OpenAiProvider, GeminiProvider],
      useFactory: (config: ConfigService, openai: OpenAiProvider, gemini: GeminiProvider) =>
        config.get<string>('ai.provider') === 'gemini' ? gemini : openai,
    },
  ],
})
export class AiModule {}
