import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Neo4jService } from '../backends/neo4j.service';
import type { CanonicalEntity, ICrudAdapter } from './crud-adapter.interface';
import {
  deserializeAttrs,
  serializeAttrs,
  toEntity,
} from './json-entity';

@Injectable()
export class GraphCrudAdapter implements ICrudAdapter {
  constructor(private readonly neo4j: Neo4jService) {}

  async create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity> {
    const finalId = id ?? randomUUID();
    if (await this.get(type, finalId)) {
      throw new Error('CONFLICT');
    }
    const driver = this.neo4j.getDriver();
    const session = driver.session({ database: this.neo4j.database() });
    try {
      await session.run(
        `CREATE (n:CrudEntity { entityType: $type, entityId: $id, attrsJson: $attrsJson })`,
        {
          type,
          id: finalId,
          attrsJson: serializeAttrs(attrs),
        },
      );
    } finally {
      await session.close();
    }
    return toEntity(type, finalId, attrs);
  }

  async get(type: string, id: string): Promise<CanonicalEntity | null> {
    const driver = this.neo4j.getDriver();
    const session = driver.session({ database: this.neo4j.database() });
    try {
      const res = await session.run(
        `MATCH (n:CrudEntity { entityType: $type, entityId: $id }) RETURN n.attrsJson AS j LIMIT 1`,
        { type, id },
      );
      const rec = res.records[0];
      if (!rec) return null;
      const j = rec.get('j') as string | null;
      if (j == null) return null;
      return toEntity(type, id, deserializeAttrs(j));
    } finally {
      await session.close();
    }
  }

  async update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null> {
    if (!(await this.get(type, id))) return null;
    const driver = this.neo4j.getDriver();
    const session = driver.session({ database: this.neo4j.database() });
    try {
      await session.run(
        `MATCH (n:CrudEntity { entityType: $type, entityId: $id })
         SET n.attrsJson = $attrsJson`,
        { type, id, attrsJson: serializeAttrs(attrs) },
      );
    } finally {
      await session.close();
    }
    return toEntity(type, id, attrs);
  }

  async delete(type: string, id: string): Promise<boolean> {
    if (!(await this.get(type, id))) return false;
    const driver = this.neo4j.getDriver();
    const session = driver.session({ database: this.neo4j.database() });
    try {
      await session.run(
        `MATCH (n:CrudEntity { entityType: $type, entityId: $id }) DETACH DELETE n`,
        { type, id },
      );
    } finally {
      await session.close();
    }
    return true;
  }
}
