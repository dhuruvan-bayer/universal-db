/** All supported storage backends (plan §8). TimescaleDB uses `sql`. */
export type AdapterKind =
  | 'memory'
  | 'sql' // relational + TimescaleDB
  | 'kv' // Redis
  | 'document' // MongoDB
  | 'widecolumn' // Cassandra / Scylla
  | 'graph' // Neo4j (entity-as-node, no traversals)
  | 'ts_influx' // InfluxDB 2 (latest snapshot per type+id)
  | 'search' // Elasticsearch / OpenSearch
  | 'vector'; // Qdrant (dummy zero-vector for CRUD-only)

export interface CanonicalEntity {
  id: string;
  type: string;
  attrs: Record<string, unknown>;
}

/** Single-entity CRUD; update = full replace of attrs (per plan). */
export interface ICrudAdapter {
  create(
    type: string,
    attrs: Record<string, unknown>,
    id?: string,
  ): Promise<CanonicalEntity>;
  get(type: string, id: string): Promise<CanonicalEntity | null>;
  update(
    type: string,
    id: string,
    attrs: Record<string, unknown>,
  ): Promise<CanonicalEntity | null>;
  delete(type: string, id: string): Promise<boolean>;
}
