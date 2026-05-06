# Universal DB (univeral-db)

A **NestJS** service that exposes one JSON API for **create, read, update, and delete** against **many different databases** at once. Clients always call the same endpoint; the server routes each **entity `type`** to the right engine (PostgreSQL, Redis, MongoDB, Cassandra, Neo4j, InfluxDB 2, Elasticsearch, Qdrant, or in-memory).

**Why it exists:** Demonstrate a single **CRUD contract** while storage stays native per backend—useful for hackathons, prototypes, or teaching how multiple data stores can sit behind one gateway.

---

## What this repo does

| Piece | Role |
|-------|------|
| **`POST /crud`** | Single entry point. Body: `op`, `type`, optional `id`, optional `attrs`. |
| **`ENTITY_ROUTING`** | Maps string `type` (e.g. `User`, `Article`) → adapter (sql, kv, document, …). See [`src/config/routing.ts`](src/config/routing.ts). |
| **Adapters** | Each implements the same interface: `create`, `get`, `update`, `delete` for that store. |
| **`GET /health`** | Process is up. |
| **`GET /ready`** | Pings backends that are configured in `.env`. |
| **`docker-compose.yml`** | Optional local stack for every external dependency. |

**Out of scope:** This is not a production API gateway (auth, RBAC, rate limits, schema validation per type are minimal). It is a focused **CRUD lab** with real drivers.

---

## How you use it

### As an API consumer

1. Start the app and dependencies (see [Quick start](#quick-start)).
2. Send **`POST http://<host>:<port>/crud`** with `Content-Type: application/json`.
3. Use a **`type`** that exists in routing (table below).
4. Use **`op`**: `create` | `get` | `update` | `delete` as required.

**Create** (server assigns `id` if you omit it):

```json
{ "op": "create", "type": "User", "attrs": { "email": "you@example.com" } }
```

**Read / update / delete** (supply `id` from a previous create):

```json
{ "op": "get", "type": "User", "id": "<uuid>" }
```

```json
{ "op": "update", "type": "User", "id": "<uuid>", "attrs": { "email": "new@example.com" } }
```

```json
{ "op": "delete", "type": "User", "id": "<uuid>" }
```

**Successful entity response:**

```json
{
  "ok": true,
  "result": { "id": "<uuid>", "type": "User", "attrs": { } }
}
```

**Successful delete:**

```json
{
  "ok": true,
  "result": { "deleted": true, "id": "<uuid>", "type": "User" }
}
```

**Error:**

```json
{
  "ok": false,
  "error": { "code": "VALIDATION | NOT_FOUND | CONFLICT | INTERNAL", "message": "..." }
}
```

`curl` example:

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"Sandbox","attrs":{"note":"hello"}}' | jq .
```

### As a developer extending the project

1. Add or change routing in **`src/config/routing.ts`** (wire a `type` to an `AdapterKind`).
2. Implement or reuse an adapter under **`src/adapters/`** and register it in **`src/crud/crud-router.service.ts`** / **`src/crud/crud.module.ts`** as needed.
3. Add backend config in **`src/backends/`** if a new driver is introduced.
4. Extend **`MISSING`** hints in **`src/crud/crud.service.ts`** if you add adapter kinds requiring env vars.
5. Run **`pnpm run smoke`** and **`pnpm run test:e2e`** before you rely on behavior.

Demo script and deep walkthrough (including manual checks in Docker for Cassandra, Neo4j, Influx): **[`SHOWCASE.md`](SHOWCASE.md)**.

---

## Entity `type` → storage

| Example `type` | Adapter kind | Typical env vars |
|----------------|--------------|-------------------|
| `Sandbox` | `memory` | None |
| `User` | `sql` (PostgreSQL via Prisma) | `DATABASE_URL` |
| `Session` | `kv` (Redis) | `REDIS_URL` |
| `Article` | `document` (MongoDB) | `MONGODB_URI`, `MONGODB_DATABASE` |
| `InventoryRow` | `widecolumn` (Cassandra) | `CASSANDRA_CONTACT_POINTS`, `CASSANDRA_LOCAL_DC`, `CASSANDRA_KEYSPACE` |
| `SocialNode` | `graph` (Neo4j) | `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`, `NEO4J_DATABASE` |
| `Telemetry` | `ts_influx` (InfluxDB 2) | `INFLUX_URL`, `INFLUX_TOKEN`, `INFLUX_ORG`, `INFLUX_BUCKET` |
| `SearchDoc` | `search` (Elasticsearch) | `ELASTICSEARCH_URL`, optional `ELASTICSEARCH_INDEX` |
| `VectorItem` | `vector` (Qdrant) | `QDRANT_URL`, optional `QDRANT_COLLECTION` |

Details and defaults live in [`.env.example`](.env.example).

**Elasticsearch:** The server image in Compose is **Elasticsearch 8**. The Node client is pinned to **`@elastic/elasticsearch` v8** so API headers match the cluster (v9 clients target ES 9 and break against ES 8).

---

## Quick start

### Prerequisites

- Node.js and **pnpm**
- Docker (recommended for databases)

### 1. Clone and install

```bash
pnpm install
```

### 2. Start databases (optional one-liner)

From this directory:

```bash
docker compose up -d
```

Compose maps **PostgreSQL** to host port **5435** (see [`docker-compose.yml`](docker-compose.yml)). If `5435` is in use on your machine, change the left side of the ports mapping **and** `DATABASE_URL`.

### 3. Configure environment

```bash
cp .env.example .env
```

Edit **`.env`**. **`INFLUX_TOKEN`** must match **`DOCKER_INFLUXDB_INIT_ADMIN_TOKEN`** in `docker-compose.yml` (default demo token is documented there).

Never commit **`.env`**—it is **gitignored**. Only **`.env.example`** belongs in Git.

### 4. Prepare PostgreSQL schema

```bash
pnpm prisma generate
pnpm prisma db push
```

### 5. Run the API

```bash
pnpm run start:dev
```

Default port **`3000`** (override with `PORT` in `.env`).

### 6. Verify

```bash
curl -s http://localhost:3000/health | jq .
curl -s http://localhost:3000/ready   | jq .
pnpm run smoke
```

**Smoke test** expects the app reachable at `http://localhost:3000` and **`jq`** installed. It runs **create + get** for each routed entity type.

---

## Scripts

| Command | Meaning |
|---------|---------|
| `pnpm run start:dev` | Dev server with reload |
| `pnpm run build` then `pnpm run start:prod` | Production-style run |
| `pnpm run smoke` | End-to-end create/get per adapter |
| `pnpm run test` | Unit tests |
| `pnpm run test:e2e` | E2E (loads `.env` via test harness) |
| `bash scripts/demo-crud.sh` | Scripted curls (needs `jq`) |

---

## Project layout (high level)

```
src/
  config/routing.ts     # type → adapter kind
  crud/                 # HTTP + orchestration + validation
  adapters/             # Per–data-store CRUD
  backends/             # Clients (ES, Cassandra, Neo4j, …)
  prisma/, redis/       # DB-specific bootstrapping
prisma/schema.prisma    # SQL entities table for Prisma
test/                   # E2e specs + env bootstrap
SHOWCASE.md             # Demo script & manual verification
```

---

## License

See **`package.json`** (`private`: true — adjust if you open-source the repo).

---

## Credits

Built with **[NestJS](https://nestjs.com/)**.
