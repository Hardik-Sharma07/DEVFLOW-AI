export interface AppConfig {
  app: {
    port: number;
    apiUrl: string;
    webUrl: string;
    env: string;
  };
  database: { url: string };
  redis: { url: string | null };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessTtl: string;
    refreshTtlDays: number;
  };
  oauth: {
    google: { clientId: string; clientSecret: string };
    github: { clientId: string; clientSecret: string };
  };
  cloudinary: { cloudName: string; apiKey: string; apiSecret: string };
  mail: { resendApiKey: string; from: string };
  ai: {
    provider: 'openai' | 'gemini';
    openaiApiKey: string;
    openaiModel: string;
    geminiApiKey: string;
    geminiModel: string;
  };
}

export const configuration = (): AppConfig => ({
  app: {
    port: parseInt(process.env.PORT ?? '4000', 10),
    apiUrl: process.env.API_URL ?? 'http://localhost:4000',
    webUrl: process.env.WEB_URL ?? 'http://localhost:3000',
    env: process.env.NODE_ENV ?? 'development',
  },
  database: { url: process.env.DATABASE_URL ?? '' },
  redis: { url: process.env.REDIS_URL ?? null },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret',
    refreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret',
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTtlDays: parseInt(process.env.JWT_REFRESH_TTL_DAYS ?? '30', 10),
  },
  oauth: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    },
    github: {
      clientId: process.env.GITHUB_CLIENT_ID ?? '',
      clientSecret: process.env.GITHUB_CLIENT_SECRET ?? '',
    },
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? '',
    apiKey: process.env.CLOUDINARY_API_KEY ?? '',
    apiSecret: process.env.CLOUDINARY_API_SECRET ?? '',
  },
  mail: {
    resendApiKey: process.env.RESEND_API_KEY ?? '',
    from: process.env.MAIL_FROM ?? 'DevFlow AI <noreply@devflow.ai>',
  },
  ai: {
    provider: (process.env.AI_PROVIDER as 'openai' | 'gemini') ?? 'openai',
    openaiApiKey: process.env.OPENAI_API_KEY ?? '',
    openaiModel: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
    geminiApiKey: process.env.GEMINI_API_KEY ?? '',
    geminiModel: process.env.GEMINI_MODEL ?? 'gemini-1.5-flash',
  },
});
