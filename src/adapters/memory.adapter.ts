import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { CanonicalEntity, ICrudAdapter } from './crud-adapter.interface';

@Injectable()
export class MemoryCrudAdapter implements ICrudAdapter {
  private readonly store = new Map<string, Record<string, unknown>>();

  private key(type: string, id: string): string {
    return `${type}:${id}`;
  }

  async create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity> {
    const finalId = id ?? randomUUID();
    const k = this.key(type, finalId);
    if (this.store.has(k)) {
      throw new Error('CONFLICT');
    }
    this.store.set(k, { ...attrs });
    return { id: finalId, type, attrs: { ...attrs } };
  }

  async get(type: string, id: string): Promise<CanonicalEntity | null> {
    const raw = this.store.get(this.key(type, id));
    if (raw === undefined) return null;
    return { id, type, attrs: { ...raw } };
  }

  async update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null> {
    const k = this.key(type, id);
    if (!this.store.has(k)) return null;
    this.store.set(k, { ...attrs });
    return { id, type, attrs: { ...attrs } };
  }

  async delete(type: string, id: string): Promise<boolean> {
    return this.store.delete(this.key(type, id));
  }
}
