import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { RedisService } from '../redis/redis.service';
import type { CanonicalEntity, ICrudAdapter } from './crud-adapter.interface';

@Injectable()
export class RedisCrudAdapter implements ICrudAdapter {
  private readonly logger = new Logger(RedisCrudAdapter.name);

  constructor(private readonly redisService: RedisService) {}

  private redisKey(type: string, id: string): string {
    return `${type}:${id}`;
  }

  private parsePayload(
    raw: string | null,
    type: string,
    id: string,
  ): CanonicalEntity | null {
    if (raw === null) return null;
    try {
      const v = JSON.parse(raw) as Record<string, unknown>;
      const attrs = (v.attrs as Record<string, unknown>) ?? v;
      if (attrs && typeof attrs === 'object' && !Array.isArray(attrs)) {
        return { id, type, attrs };
      }
      return { id, type, attrs: {} };
    } catch {
      this.logger.warn('Invalid JSON in Redis for key');
      return null;
    }
  }

  private serialize(entity: CanonicalEntity): string {
    return JSON.stringify({
      id: entity.id,
      type: entity.type,
      attrs: entity.attrs,
    });
  }

  async create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity> {
    const redis = this.redisService.getClient();
    const finalId = id ?? randomUUID();
    const key = this.redisKey(type, finalId);
    const entity: CanonicalEntity = { id: finalId, type, attrs: { ...attrs } };
    const n = await redis.set(key, this.serialize(entity), 'NX');
    if (n !== 'OK') {
      throw new Error('CONFLICT');
    }
    return entity;
  }

  async get(type: string, id: string): Promise<CanonicalEntity | null> {
    const redis = this.redisService.getClient();
    const raw = await redis.get(this.redisKey(type, id));
    return this.parsePayload(raw, type, id);
  }

  async update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null> {
    const redis = this.redisService.getClient();
    const key = this.redisKey(type, id);
    const exists = await redis.exists(key);
    if (!exists) return null;
    const entity: CanonicalEntity = { id, type, attrs: { ...attrs } };
    await redis.set(key, this.serialize(entity));
    return entity;
  }

  async delete(type: string, id: string): Promise<boolean> {
    const redis = this.redisService.getClient();
    const n = await redis.del(this.redisKey(type, id));
    return n > 0;
  }
}
