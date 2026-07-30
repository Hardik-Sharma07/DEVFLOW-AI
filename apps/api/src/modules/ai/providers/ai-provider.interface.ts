export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiCompletionOptions {
  temperature?: number;
  maxTokens?: number;
  /** Ask the provider for a strict-JSON response when supported. */
  json?: boolean;
}

/**
 * Provider abstraction: the rest of the app depends only on this interface,
 * so swapping OpenAI for Gemini (or anything else) is a config change
 * (AI_PROVIDER=gemini), not a refactor.
 */
export interface AiProvider {
  readonly name: string;
  isConfigured(): boolean;
  complete(messages: AiMessage[], options?: AiCompletionOptions): Promise<string>;
}

export const AI_PROVIDER = Symbol('AI_PROVIDER');
