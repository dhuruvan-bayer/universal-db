import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;

  get isReady(): boolean {
    return this.client !== null && this.client.status === 'ready';
  }

  isConfigured(): boolean {
    return Boolean(process.env.REDIS_URL?.trim());
  }

  getClient(): Redis {
    if (!this.client) {
      throw new Error('Redis is not configured (set REDIS_URL)');
    }
    return this.client;
  }

  async onModuleInit(): Promise<void> {
    const url = process.env.REDIS_URL?.trim();
    if (!url) {
      this.logger.warn('REDIS_URL not set; KV adapter will be unavailable');
      return;
    }
    this.client = new Redis(url, {
      maxRetriesPerRequest: 3,
      lazyConnect: false,
    });
    this.client.on('error', (err) => this.logger.warn(`Redis: ${err.message}`));
    try {
      await this.client.ping();
      this.logger.log('Redis connected');
    } catch (e) {
      this.logger.error('Redis ping failed; KV routes may fail until Redis is up');
      this.logger.debug(e);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
    }
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      const r = await this.client.ping();
      return r === 'PONG';
    } catch {
      return false;
    }
  }
}
