import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { AiCompletionOptions, AiMessage, AiProvider } from './ai-provider.interface';

@Injectable()
export class GeminiProvider implements AiProvider {
  readonly name = 'gemini';
  private readonly client: GoogleGenerativeAI | null;
  private readonly model: string;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('ai.geminiApiKey');
    this.client = apiKey ? new GoogleGenerativeAI(apiKey) : null;
    this.model = config.getOrThrow<string>('ai.geminiModel');
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  async complete(messages: AiMessage[], options?: AiCompletionOptions): Promise<string> {
    if (!this.client) {
      throw new ServiceUnavailableException('Gemini is not configured (missing GEMINI_API_KEY)');
    }
    const systemInstruction = messages.find((m) => m.role === 'system')?.content;
    const model = this.client.getGenerativeModel({
      model: this.model,
      systemInstruction,
      generationConfig: {
        temperature: options?.temperature ?? 0.4,
        maxOutputTokens: options?.maxTokens ?? 2048,
        ...(options?.json ? { responseMimeType: 'application/json' } : {}),
      },
    });
    const conversation = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: m.content }],
      }));
    const result = await model.generateContent({ contents: conversation });
    return result.response.text();
  }
}
