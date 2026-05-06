import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CassandraService } from '../backends/cassandra.service';
import type { CanonicalEntity, ICrudAdapter } from './crud-adapter.interface';
import {
  deserializeAttrs,
  serializeAttrs,
  toEntity,
} from './json-entity';

@Injectable()
export class WideColumnCrudAdapter implements ICrudAdapter {
  constructor(private readonly cassandra: CassandraService) {}

  private table(): string {
    return `${this.cassandra.keyspace()}.entities`;
  }

  async create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity> {
    const finalId = id ?? randomUUID();
    if (await this.get(type, finalId)) {
      throw new Error('CONFLICT');
    }
    const client = this.cassandra.getClient();
    await client.execute(
      `INSERT INTO ${this.table()} (entity_type, id, attrs) VALUES (?, ?, ?)`,
      [type, finalId, serializeAttrs(attrs)],
      { prepare: true },
    );
    return toEntity(type, finalId, attrs);
  }

  async get(type: string, id: string): Promise<CanonicalEntity | null> {
    const client = this.cassandra.getClient();
    const rs = await client.execute(
      `SELECT attrs FROM ${this.table()} WHERE entity_type = ? AND id = ?`,
      [type, id],
      { prepare: true },
    );
    const row = rs.first();
    if (!row) return null;
    return toEntity(type, id, deserializeAttrs(row.get('attrs') as string));
  }

  async update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null> {
    if (!(await this.get(type, id))) return null;
    const client = this.cassandra.getClient();
    await client.execute(
      `UPDATE ${this.table()} SET attrs = ? WHERE entity_type = ? AND id = ?`,
      [serializeAttrs(attrs), type, id],
      { prepare: true },
    );
    return toEntity(type, id, attrs);
  }

  async delete(type: string, id: string): Promise<boolean> {
    if (!(await this.get(type, id))) return false;
    const client = this.cassandra.getClient();
    await client.execute(
      `DELETE FROM ${this.table()} WHERE entity_type = ? AND id = ?`,
      [type, id],
      { prepare: true },
    );
    return true;
  }
}
