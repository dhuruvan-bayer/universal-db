import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ElasticsearchService } from '../backends/elasticsearch.service';
import type { CanonicalEntity, ICrudAdapter } from './crud-adapter.interface';
import { toEntity } from './json-entity';

function docId(type: string, id: string): string {
  return Buffer.from(`${type}::${id}`, 'utf8').toString('base64url');
}

@Injectable()
export class SearchCrudAdapter implements ICrudAdapter {
  private readonly logger = new Logger(SearchCrudAdapter.name);

  constructor(private readonly es: ElasticsearchService) {}

  private index(): string {
    return this.es.indexName();
  }

  async create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity> {
    const finalId = id ?? randomUUID();
    const client = this.es.getClient();
    const body = { type, id: finalId, attrs };
    try {
      await client.create({
        index: this.index(),
        id: docId(type, finalId),
        document: body,
      });
    } catch (e: unknown) {
      const status = (e as { meta?: { statusCode?: number } })?.meta
        ?.statusCode;
      if (status === 409) {
        throw new Error('CONFLICT');
      }
      this.logger.error(e);
      throw e;
    }
    return toEntity(type, finalId, attrs);
  }

  async get(type: string, id: string): Promise<CanonicalEntity | null> {
    const client = this.es.getClient();
    try {
      const res = await client.get({
        index: this.index(),
        id: docId(type, id),
      });
      const src = res._source as {
        type?: string;
        id?: string;
        attrs?: Record<string, unknown>;
      };
      if (!src?.attrs || typeof src.attrs !== 'object') return null;
      return toEntity(type, id, src.attrs);
    } catch (e: unknown) {
      const status = (e as { meta?: { statusCode?: number } })?.meta
        ?.statusCode;
      if (status === 404) return null;
      throw e;
    }
  }

  async update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null> {
    if (!(await this.get(type, id))) return null;
    const client = this.es.getClient();
    await client.index({
      index: this.index(),
      id: docId(type, id),
      document: { type, id, attrs },
    });
    return toEntity(type, id, attrs);
  }

  async delete(type: string, id: string): Promise<boolean> {
    const client = this.es.getClient();
    try {
      await client.delete({
        index: this.index(),
        id: docId(type, id),
      });
      return true;
    } catch (e: unknown) {
      const status = (e as { meta?: { statusCode?: number } })?.meta
        ?.statusCode;
      if (status === 404) return false;
      throw e;
    }
  }
}
