import type { AdapterKind } from '../adapters/crud-adapter.interface';

/**
 * Maps logical entity `type` (from CRUD JSON) to a storage adapter.
 * Every adapter kind from the plan is represented by at least one example `type`.
 */
export const ENTITY_ROUTING: Record<string, AdapterKind> = {
  // Relational / Timescale → sql
  User: 'sql',
  // Key–value
  Session: 'kv',
  // In-memory (no external DB)
  Sandbox: 'memory',
  // Document (MongoDB)
  Article: 'document',
  // Wide-column (Cassandra)
  InventoryRow: 'widecolumn',
  // Graph (Neo4j)
  SocialNode: 'graph',
  // Time-series (InfluxDB 2)
  Telemetry: 'ts_influx',
  // Search (Elasticsearch)
  SearchDoc: 'search',
  // Vector (Qdrant)
  VectorItem: 'vector',
};
