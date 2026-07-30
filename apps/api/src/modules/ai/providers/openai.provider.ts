import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { AiCompletionOptions, AiMessage, AiProvider } from './ai-provider.interface';

@Injectable()
export class OpenAiProvider implements AiProvider {
  readonly name = 'openai';
  private readonly client: OpenAI | null;
  private readonly model: string;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('ai.openaiApiKey');
    this.client = apiKey ? new OpenAI({ apiKey }) : null;
    this.model = config.getOrThrow<string>('ai.openaiModel');
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  async complete(messages: AiMessage[], options?: AiCompletionOptions): Promise<string> {
    if (!this.client) {
      throw new ServiceUnavailableException('OpenAI is not configured (missing OPENAI_API_KEY)');
    }
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages,
      temperature: options?.temperature ?? 0.4,
      max_tokens: options?.maxTokens ?? 2048,
      ...(options?.json ? { response_format: { type: 'json_object' as const } } : {}),
    });
    return response.choices[0]?.message?.content ?? '';
  }
}
