import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  QDRANT_VECTOR_SIZE,
  QdrantService,
} from '../backends/qdrant.service';
import type { CanonicalEntity, ICrudAdapter } from './crud-adapter.interface';
import { toEntity } from './json-entity';

/** Deterministic UUID for Qdrant point id from (type, id) — no ESM uuid dep for Jest. */
function pointUuid(type: string, id: string): string {
  const hash = createHash('sha256').update(`${type}::${id}`).digest();
  const bytes = Buffer.alloc(16);
  hash.copy(bytes, 0, 0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

@Injectable()
export class VectorCrudAdapter implements ICrudAdapter {
  constructor(private readonly qdrant: QdrantService) {}

  private zeroVector(): number[] {
    return new Array(QDRANT_VECTOR_SIZE).fill(0);
  }

  async create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity> {
    const finalId = id ?? randomUUID();
    const pid = pointUuid(type, finalId);
    const client = this.qdrant.getClient();
    const coll = this.qdrant.collectionName();
    if (await this.get(type, finalId)) {
      throw new Error('CONFLICT');
    }
    await client.upsert(coll, {
      wait: true,
      points: [
        {
          id: pid,
          vector: this.zeroVector(),
          payload: { type, id: finalId, attrs },
        },
      ],
    });
    return toEntity(type, finalId, attrs);
  }

  async get(type: string, id: string): Promise<CanonicalEntity | null> {
    const client = this.qdrant.getClient();
    const coll = this.qdrant.collectionName();
    const pid = pointUuid(type, id);
    const res = await client.retrieve(coll, {
      ids: [pid],
      with_payload: true,
    });
    const p = res[0];
    if (!p?.payload) return null;
    const pl = p.payload as {
      type?: string;
      id?: string;
      attrs?: Record<string, unknown>;
    };
    const attrs =
      pl.attrs && typeof pl.attrs === 'object' && !Array.isArray(pl.attrs)
        ? pl.attrs
        : {};
    return toEntity(type, id, attrs);
  }

  async update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null> {
    if (!(await this.get(type, id))) return null;
    const client = this.qdrant.getClient();
    const coll = this.qdrant.collectionName();
    const pid = pointUuid(type, id);
    await client.upsert(coll, {
      wait: true,
      points: [
        {
          id: pid,
          vector: this.zeroVector(),
          payload: { type, id, attrs },
        },
      ],
    });
    return toEntity(type, id, attrs);
  }

  async delete(type: string, id: string): Promise<boolean> {
    if (!(await this.get(type, id))) return false;
    const client = this.qdrant.getClient();
    const coll = this.qdrant.collectionName();
    const pid = pointUuid(type, id);
    await client.delete(coll, {
      wait: true,
      points: [pid],
    });
    return true;
  }
}
