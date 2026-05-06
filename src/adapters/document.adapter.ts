import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { MongoService } from '../backends/mongo.service';
import type { CanonicalEntity, ICrudAdapter } from './crud-adapter.interface';
import { toEntity } from './json-entity';

@Injectable()
export class DocumentCrudAdapter implements ICrudAdapter {
  constructor(private readonly mongo: MongoService) {}

  private coll() {
    return this.mongo.getDb().collection('mongo_entities');
  }

  async create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity> {
    const finalId = id ?? randomUUID();
    try {
      await this.coll().insertOne({
        type,
        id: finalId,
        attrs,
      });
    } catch (e: unknown) {
      const code = (e as { code?: number }).code;
      if (code === 11000) {
        throw new Error('CONFLICT');
      }
      throw e;
    }
    return toEntity(type, finalId, attrs);
  }

  async get(type: string, id: string): Promise<CanonicalEntity | null> {
    const doc = await this.coll().findOne({ type, id });
    if (!doc) return null;
    const attrs =
      doc.attrs &&
      typeof doc.attrs === 'object' &&
      !Array.isArray(doc.attrs)
        ? (doc.attrs as Record<string, unknown>)
        : {};
    return toEntity(type, id, attrs);
  }

  async update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null> {
    const r = await this.coll().findOneAndUpdate(
      { type, id },
      { $set: { attrs } },
      { returnDocument: 'after' },
    );
    if (!r || !r.value) return null;
    return toEntity(type, id, attrs);
  }

  async delete(type: string, id: string): Promise<boolean> {
    const r = await this.coll().deleteOne({ type, id });
    return r.deletedCount === 1;
  }
}
