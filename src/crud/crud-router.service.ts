import { Injectable } from '@nestjs/common';
import type { AdapterKind, ICrudAdapter } from '../adapters/crud-adapter.interface';
import { DocumentCrudAdapter } from '../adapters/document.adapter';
import { GraphCrudAdapter } from '../adapters/graph.adapter';
import { InfluxCrudAdapter } from '../adapters/influx.adapter';
import { MemoryCrudAdapter } from '../adapters/memory.adapter';
import { RedisCrudAdapter } from '../adapters/redis.adapter';
import { SearchCrudAdapter } from '../adapters/search.adapter';
import { SqlCrudAdapter } from '../adapters/sql.adapter';
import { VectorCrudAdapter } from '../adapters/vector.adapter';
import { WideColumnCrudAdapter } from '../adapters/widecolumn.adapter';

@Injectable()
export class CrudRouterService {
  constructor(
    private readonly memory: MemoryCrudAdapter,
    private readonly sql: SqlCrudAdapter,
    private readonly kv: RedisCrudAdapter,
    private readonly document: DocumentCrudAdapter,
    private readonly widecolumn: WideColumnCrudAdapter,
    private readonly graph: GraphCrudAdapter,
    private readonly tsInflux: InfluxCrudAdapter,
    private readonly search: SearchCrudAdapter,
    private readonly vector: VectorCrudAdapter,
  ) {}

  getAdapter(kind: AdapterKind): ICrudAdapter {
    switch (kind) {
      case 'memory':
        return this.memory;
      case 'sql':
        return this.sql;
      case 'kv':
        return this.kv;
      case 'document':
        return this.document;
      case 'widecolumn':
        return this.widecolumn;
      case 'graph':
        return this.graph;
      case 'ts_influx':
        return this.tsInflux;
      case 'search':
        return this.search;
      case 'vector':
        return this.vector;
      default: {
        const _exhaustive: never = kind;
        return _exhaustive;
      }
    }
  }
}
