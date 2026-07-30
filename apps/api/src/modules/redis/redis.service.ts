import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Thin Redis wrapper used for caching (analytics, GitHub responses) and
 * presence. Degrades to a no-op when REDIS_URL is not configured so local
 * development works without extra services.
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis | null = null;

  constructor(config: ConfigService) {
    const url = config.get<string | null>('redis.url');
    if (url) {
      this.client = new Redis(url, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
        retryStrategy: (times) => (times > 5 ? null : Math.min(times * 200, 2000)),
      });
      this.client.on('error', (err) => this.logger.warn(`Redis error: ${err.message}`));
      void this.client.connect().catch((err) => {
        this.logger.warn(`Redis unavailable, caching disabled: ${err.message}`);
      });
    } else {
      this.logger.log('REDIS_URL not set — caching disabled');
    }
  }

  get isEnabled(): boolean {
    return this.client !== null && this.client.status === 'ready';
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.isEnabled) return null;
    try {
      const raw = await this.client!.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.isEnabled) return;
    try {
      await this.client!.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      /* cache failures must never break requests */
    }
  }

  async del(...keys: string[]): Promise<void> {
    if (!this.isEnabled || keys.length === 0) return;
    try {
      await this.client!.del(...keys);
    } catch {
      /* ignore */
    }
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (!this.isEnabled) return;
    try {
      const keys = await this.client!.keys(`${prefix}*`);
      if (keys.length) await this.client!.del(...keys);
    } catch {
      /* ignore */
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) await this.client.quit().catch(() => undefined);
  }
}
