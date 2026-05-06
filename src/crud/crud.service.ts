import { Injectable, Logger } from '@nestjs/common';
import type { AdapterKind } from '../adapters/crud-adapter.interface';
import { ENTITY_ROUTING } from '../config/routing';
import { CassandraService } from '../backends/cassandra.service';
import { ElasticsearchService } from '../backends/elasticsearch.service';
import { InfluxService } from '../backends/influx.service';
import { MongoService } from '../backends/mongo.service';
import { Neo4jService } from '../backends/neo4j.service';
import { QdrantService } from '../backends/qdrant.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import type { CrudRequestBody, CrudResponse } from './crud.types';
import type { ErrorCode } from './crud.types';
import { CrudRouterService } from './crud-router.service';

const MISSING: Partial<Record<AdapterKind, string>> = {
  kv: 'Set REDIS_URL and start Redis',
  document: 'Set MONGODB_URI and start MongoDB',
  widecolumn:
    'Set CASSANDRA_CONTACT_POINTS (and CASSANDRA_LOCAL_DC if needed) and start Cassandra',
  graph:
    'Set NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD and start Neo4j',
  ts_influx:
    'Set INFLUX_URL, INFLUX_TOKEN, INFLUX_ORG, INFLUX_BUCKET and start InfluxDB 2',
  search:
    'Set ELASTICSEARCH_URL and start Elasticsearch/OpenSearch',
  vector: 'Set QDRANT_URL and start Qdrant',
};

@Injectable()
export class CrudService {
  private readonly logger = new Logger(CrudService.name);

  constructor(
    private readonly router: CrudRouterService,
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
    private readonly mongo: MongoService,
    private readonly cassandra: CassandraService,
    private readonly neo4j: Neo4jService,
    private readonly influx: InfluxService,
    private readonly elasticsearch: ElasticsearchService,
    private readonly qdrant: QdrantService,
  ) {}

  err(code: ErrorCode, message: string): CrudResponse {
    return { ok: false, error: { code, message } };
  }

  private validate(body: CrudRequestBody): CrudResponse | null {
    if (!body || typeof body !== 'object') {
      return this.err('VALIDATION', 'Body must be a JSON object');
    }
    const { op, type } = body;
    if (!op || !['create', 'get', 'update', 'delete'].includes(op)) {
      return this.err('VALIDATION', 'Invalid or missing op');
    }
    if (!type || typeof type !== 'string' || type.trim() === '') {
      return this.err('VALIDATION', 'Invalid or missing type');
    }

    if (op === 'get' || op === 'update' || op === 'delete') {
      if (!body.id || typeof body.id !== 'string') {
        return this.err('VALIDATION', 'id is required for this operation');
      }
    }
    if (op === 'create' || op === 'update') {
      if (body.attrs !== undefined && typeof body.attrs !== 'object') {
        return this.err('VALIDATION', 'attrs must be an object when provided');
      }
    }
    if (op === 'update' && (!body.attrs || typeof body.attrs !== 'object')) {
      return this.err('VALIDATION', 'attrs is required for update');
    }
    return null;
  }

  execute(body: CrudRequestBody): Promise<CrudResponse> {
    const validationError = this.validate(body);
    if (validationError) {
      return Promise.resolve(validationError);
    }

    const routingError = this.checkRouting(body);
    if (routingError) {
      return Promise.resolve(routingError);
    }

    const kind = ENTITY_ROUTING[body.type!]!;
    const adapter = this.router.getAdapter(kind);

    return this.dispatch(adapter, body);
  }

  private backendReady(kind: AdapterKind): boolean {
    switch (kind) {
      case 'memory':
        return true;
      case 'sql':
        return true;
      case 'kv':
        return this.redis.isConfigured();
      case 'document':
        return this.mongo.isConfigured() && this.mongo.isConnected();
      case 'widecolumn':
        return this.cassandra.isConfigured() && this.cassandra.isConnected();
      case 'graph':
        return this.neo4j.isConfigured() && this.neo4j.isConnected();
      case 'ts_influx':
        return this.influx.isConfigured();
      case 'search':
        return (
          this.elasticsearch.isConfigured() && this.elasticsearch.isConnected()
        );
      case 'vector':
        return this.qdrant.isConfigured() && this.qdrant.isConnected();
      default: {
        const _e: never = kind;
        return _e;
      }
    }
  }

  private checkRouting(body: CrudRequestBody): CrudResponse | null {
    const t = body.type!;
    const kind = ENTITY_ROUTING[t];
    if (!kind) {
      return this.err('VALIDATION', `Unknown entity type: ${t}`);
    }
    if (!this.backendReady(kind)) {
      const hint = MISSING[kind] ?? 'Check env vars and server logs';
      return this.err(
        'INTERNAL',
        `Storage backend for "${kind}" is not available. ${hint}`,
      );
    }
    return null;
  }

  private async dispatch(
    adapter: import('../adapters/crud-adapter.interface').ICrudAdapter,
    body: CrudRequestBody,
  ): Promise<CrudResponse> {
    const type = body.type!;
    try {
      switch (body.op) {
        case 'create': {
          const attrs =
            body.attrs && typeof body.attrs === 'object' ? body.attrs : {};
          const id = body.id?.trim() ? body.id : undefined;
          const entity = await adapter.create(
            type,
            attrs as Record<string, unknown>,
            id,
          );
          return { ok: true, result: entity };
        }
        case 'get': {
          const entity = await adapter.get(type, body.id!);
          if (!entity) {
            return this.err('NOT_FOUND', 'No entity for this type and id');
          }
          return { ok: true, result: entity };
        }
        case 'update': {
          const entity = await adapter.update(
            type,
            body.id!,
            body.attrs as Record<string, unknown>,
          );
          if (!entity) {
            return this.err('NOT_FOUND', 'No entity for this type and id');
          }
          return { ok: true, result: entity };
        }
        case 'delete': {
          const ok = await adapter.delete(type, body.id!);
          if (!ok) {
            return this.err('NOT_FOUND', 'No entity for this type and id');
          }
          return {
            ok: true,
            result: { deleted: true, id: body.id!, type },
          };
        }
        default:
          return this.err('VALIDATION', 'Unsupported operation');
      }
    } catch (e: unknown) {
      if (e instanceof Error && e.message === 'CONFLICT') {
        return this.err('CONFLICT', 'Entity already exists');
      }
      this.logger.error('Adapter error', e);
      return this.err(
        'INTERNAL',
        'Operation failed (see server logs for details)',
      );
    }
  }

  async readiness(): Promise<{
    ok: boolean;
    checks: Record<string, boolean>;
  }> {
    const checks: Record<string, boolean> = {
      prisma: await this.pingPrisma(),
    };

    if (this.redis.isConfigured()) {
      checks.redis = await this.redis.ping();
    }
    if (this.mongo.isConfigured()) {
      checks.mongodb = await this.mongo.ping();
    }
    if (this.cassandra.isConfigured()) {
      checks.cassandra = await this.cassandra.ping();
    }
    if (this.neo4j.isConfigured()) {
      checks.neo4j = await this.neo4j.ping();
    }
    if (this.influx.isConfigured()) {
      checks.influxdb = await this.influx.ping();
    }
    if (this.elasticsearch.isConfigured()) {
      checks.elasticsearch = await this.elasticsearch.ping();
    }
    if (this.qdrant.isConfigured()) {
      checks.qdrant = await this.qdrant.ping();
    }

    const ok = Object.values(checks).every(Boolean);
    return { ok, checks };
  }

  private async pingPrisma(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
