# Universal DB — Team showcase

This document summarizes what **univeral-db** does, how to demo it live, and how to **prove** each backend is really storing data (API samples + manual checks).

---

## 1. What I built

- A single **NestJS** service exposing **`POST /crud`** (JSON body).
- The **`type`** field routes each logical entity to a **different storage backend** (SQL, Redis, MongoDB, Cassandra, Neo4j, InfluxDB 2, Elasticsearch, Qdrant, plus in-memory).
- One **readiness** endpoint: **`GET /ready`** — reports whether each configured dependency answers a ping.
- A **smoke script** (`pnpm run smoke`) that creates and reads back one entity per backend to catch regressions quickly.

**Design choice:** One canonical shape in the API — `type`, `id`, `attrs` — while each adapter maps that to its native model (tables, keys, documents, points, etc.).

---

## 2. API contract (`POST /crud`)

| Field   | Required | Purpose |
|---------|----------|---------|
| `op`    | Yes      | `create` \| `get` \| `update` \| `delete` |
| `type`  | Yes      | Routes to a storage adapter (see routing table below). |
| `attrs` | For create/update | JSON object with arbitrary fields. |
| `id`    | For get/update/delete; optional on create | Entity id (UUID if omitted on create). |

**Success response**

```json
{
  "ok": true,
  "result": {
    "id": "<uuid>",
    "type": "<same as request type>",
    "attrs": { }
  }
}
```

**Delete success**

```json
{
  "ok": true,
  "result": {
    "deleted": true,
    "id": "<uuid>",
    "type": "<type>"
  }
}
```

**Error response**

```json
{
  "ok": false,
  "error": {
    "code": "VALIDATION | NOT_FOUND | CONFLICT | INTERNAL",
    "message": "..."
  }
}
```

---

## 3. Entity routing (`type` → storage)

| `type`         | Backend        | Example purpose in the demo |
|----------------|----------------|------------------------------|
| `Sandbox`      | In-memory map  | Fast smoke without any DB    |
| `User`         | PostgreSQL (Prisma) | Relational / universal row table |
| `Session`      | Redis          | Key–value session blob       |
| `Article`      | MongoDB        | Document store               |
| `InventoryRow` | Cassandra      | Wide-column                  |
| `SocialNode`   | Neo4j          | Graph node                   |
| `Telemetry`    | InfluxDB 2     | Time-series point            |
| `SearchDoc`    | Elasticsearch  | Search index document        |
| `VectorItem`   | Qdrant         | Vector DB (payload + fixed zero vector for demo) |

---

## 4. Local stack (Docker Compose)

Typical services and **host ports** (see `docker-compose.yml` if yours differ):

| Service        | Host port (default) |
|----------------|---------------------|
| PostgreSQL     | **5435** → 5432 in container |
| Redis          | 6379                |
| MongoDB        | 27017               |
| Cassandra      | 9042                |
| Neo4j          | 7474 (HTTP), 7687 (Bolt) |
| InfluxDB 2     | 8086                |
| Elasticsearch 8| 9200                |
| Qdrant         | 6333                |

Copy **`.env.example` → `.env`**, start dependencies, run **`pnpm prisma db push`** (or migrate) for Postgres, then:

```bash
pnpm start:dev
```

---

## 5. Sample requests and responses

Assume base URL **`http://localhost:3000`**. Pipe through **`jq .`** for readable JSON.

### 5.1 Readiness

**Request**

```bash
curl -sS http://localhost:3000/ready | jq .
```

**Example response**

```json
{
  "ok": true,
  "checks": {
    "prisma": true,
    "redis": true,
    "mongodb": true,
    "cassandra": true,
    "neo4j": true,
    "influxdb": true,
    "elasticsearch": true,
    "qdrant": true
  }
}
```

### 5.2 `Sandbox` — full CRUD (in-memory)

Use one **`id`** throughout (from **`create`**). Replace **`YOUR_SANDBOX_ID`** below with the **`result.id`** you receive.

#### Create

**Request**

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"Sandbox","attrs":{"note":"demo"}}' | jq .
```

**Example response**

```json
{
  "ok": true,
  "result": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "type": "Sandbox",
    "attrs": {
      "note": "demo"
    }
  }
}
```

#### Get

**Request**

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"get","type":"Sandbox","id":"YOUR_SANDBOX_ID"}' | jq .
```

**Example response**

```json
{
  "ok": true,
  "result": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "type": "Sandbox",
    "attrs": {
      "note": "demo"
    }
  }
}
```

#### Update

**Request** (`attrs` replaces stored attributes for that entity)

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"update","type":"Sandbox","id":"YOUR_SANDBOX_ID","attrs":{"note":"updated"}}' | jq .
```

**Example response**

```json
{
  "ok": true,
  "result": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "type": "Sandbox",
    "attrs": {
      "note": "updated"
    }
  }
}
```

#### Delete

**Request**

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"delete","type":"Sandbox","id":"YOUR_SANDBOX_ID"}' | jq .
```

**Example response**

```json
{
  "ok": true,
  "result": {
    "deleted": true,
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "type": "Sandbox"
  }
}
```

#### Get after delete (not found)

**Request**

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"get","type":"Sandbox","id":"YOUR_SANDBOX_ID"}' | jq .
```

**Example response**

```json
{
  "ok": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "No entity for this type and id"
  }
}
```

> **Note:** `Sandbox` data disappears when the Node process restarts.

---

### 5.3 `User` — full CRUD (PostgreSQL / Prisma)

Same flow as **`Sandbox`**, but rows survive API restarts when Postgres is up. Replace **`YOUR_USER_ID`** with **`result.id`** from **create**.

#### Create

**Request**

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"User","attrs":{"email":"demo@team.local"}}' | jq .
```

**Example response**

```json
{
  "ok": true,
  "result": {
    "id": "8b822ccb-f241-431b-b160-c277c0ee35f0",
    "type": "User",
    "attrs": {
      "email": "demo@team.local"
    }
  }
}
```

#### Get

**Request**

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"get","type":"User","id":"YOUR_USER_ID"}' | jq .
```

**Example response**

```json
{
  "ok": true,
  "result": {
    "id": "8b822ccb-f241-431b-b160-c277c0ee35f0",
    "type": "User",
    "attrs": {
      "email": "demo@team.local"
    }
  }
}
```

#### Update

**Request**

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"update","type":"User","id":"YOUR_USER_ID","attrs":{"email":"updated@team.local"}}' | jq .
```

**Example response**

```json
{
  "ok": true,
  "result": {
    "id": "8b822ccb-f241-431b-b160-c277c0ee35f0",
    "type": "User",
    "attrs": {
      "email": "updated@team.local"
    }
  }
}
```

#### Delete

**Request**

```bash
curl -sS -X POST http://localhost:3000/crud \
  -H 'Content-Type: application/json' \
  -d '{"op":"delete","type":"User","id":"YOUR_USER_ID"}' | jq .
```

**Example response**

```json
{
  "ok": true,
  "result": {
    "deleted": true,
    "id": "8b822ccb-f241-431b-b160-c277c0ee35f0",
    "type": "User"
  }
}
```

#### Delete when already gone (not found)

**Example response**

```json
{
  "ok": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "No entity for this type and id"
  }
}
```

---

### 5.4 All operations — quick reference

| `op` | Body fields | Success `result` |
|------|-------------|------------------|
| **`create`** | `op`, `type`, optional `attrs` (object), optional `id` | `{ id, type, attrs }` |
| **`get`** | `op`, `type`, **`id`** | `{ id, type, attrs }` |
| **`update`** | `op`, `type`, **`id`**, **`attrs`** (object) | `{ id, type, attrs }` |
| **`delete`** | `op`, `type`, **`id`** | `{ deleted: true, id, type }` |

**Common error responses**

| Situation | Example `error.code` |
|-----------|----------------------|
| Missing `id` for get/update/delete | `VALIDATION` |
| Unknown `type` | `VALIDATION` |
| No row for `type` + `id` | `NOT_FOUND` |
| Create with an `id` that already exists (adapters that enforce uniqueness) | `CONFLICT` |
| Backend down / adapter threw | `INTERNAL` |

---

### 5.5 One-liners per backend (**`create`**)

Replace attribute blobs as you like; each should return `"ok": true`.

```bash
# Redis
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"Session","attrs":{"tok":"demo"}}' | jq .

# MongoDB
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"Article","attrs":{"title":"demo"}}' | jq .

# Cassandra
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"InventoryRow","attrs":{"sku":"demo-1"}}' | jq .

# Neo4j
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"SocialNode","attrs":{"name":"demo"}}' | jq .

# InfluxDB 2
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"Telemetry","attrs":{"v":42}}' | jq .

# Elasticsearch
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"SearchDoc","attrs":{"q":"demo"}}' | jq .

# Qdrant
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"VectorItem","attrs":{"label":"demo"}}' | jq .
```

### 5.6 Same `id` — **get**, **update**, **delete** (any routed `type`)

After **`create`**, substitute **`YOUR_TYPE`**, **`YOUR_ID`**, and attrs. Responses match **§5.2–5.3** (success entity, delete shape, or **`NOT_FOUND`**).

```bash
# Read
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"get","type":"YOUR_TYPE","id":"YOUR_ID"}' | jq .

# Update (replace attrs with fields your entity uses)
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"update","type":"YOUR_TYPE","id":"YOUR_ID","attrs":{"key":"value"}}' | jq .

# Delete
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"delete","type":"YOUR_TYPE","id":"YOUR_ID"}' | jq .
```

**Example:** `Article` update title after create:

```bash
curl -sS -X POST http://localhost:3000/crud -H 'Content-Type: application/json' \
  -d '{"op":"update","type":"Article","id":"YOUR_ARTICLE_ID","attrs":{"title":"new title"}}' | jq .
```

---

## 6. Automated end-to-end check

From the project root:

```bash
pnpm run smoke
```

This hits **`/ready`**, then for each routed `type` runs **create + get**. Exit code `0` means all adapters passed.

---

## 7. Manual verification (prove data landed)

Use the **`id`** returned from your **create** response (`result.id`). Adjust connection strings and ports to match your **`.env`**.

### 7.0 Why some commands failed in a normal terminal

- **Cypher** (`MATCH … RETURN`) and **Flux** (`from(bucket:) … |> …`) are not shell commands. Pasting them into **zsh/bash** will error (`command not found`, `parse error near '|'`). Run them **inside** Neo4j Browser, Influx Data Explorer, or via **`docker compose exec …`** as below.
- **`cqlsh`**, **`cypher-shell`**, and **`influx`** may be **missing on your Mac** even when Docker is running. You do **not** need to install them if you use the **compose service** that already includes the CLI:

```bash
cd /path/to/univeral-db    # folder that contains docker-compose.yml
docker compose ps           # confirm services are up
```

The examples in **7.4–7.6** use **`docker compose exec <service> …`** so they work without local installs. (Service names match this repo: `cassandra`, `neo4j`, `influxdb`.)

### 7.1 PostgreSQL — table `entities`

Prisma maps the SQL adapter to table **`entities`** with columns **`type`**, **`id`**, **`attrs`** (JSON as text).

```bash
psql "postgresql://postgres:postgres@127.0.0.1:5435/universal_db" \
  -c "SELECT type, id, attrs FROM entities WHERE type = 'User' ORDER BY id DESC LIMIT 5;"
```

You should see a row where **`id`** matches your API **`User`** create and **`attrs`** matches the JSON you sent.

### 7.2 Redis — key `Session:<uuid>`

```bash
redis-cli GET "Session:<paste-session-uuid-from-api>"
```

Value is JSON: `{"id":"...","type":"Session","attrs":{...}}`.

### 7.3 MongoDB — collection `mongo_entities`

Database name comes from **`MONGODB_DATABASE`** in `.env` (default `universal_db`).

```bash
mongosh "mongodb://127.0.0.1:27017/universal_db" \
  --eval 'db.mongo_entities.find({ type: "Article" }).sort({_id:-1}).limit(3).pretty()'
```

### 7.4 Cassandra — table `entities` in keyspace `universal` (default)

**Via Docker** (no local `cqlsh` required):

```bash
cd /path/to/univeral-db
docker compose exec cassandra cqlsh -e "SELECT entity_type, id, attrs FROM universal.entities WHERE entity_type = 'InventoryRow' LIMIT 10;"
```

If you **did** install `cqlsh` on the host, you can still use:

```bash
cqlsh 127.0.0.1 9042 -e "SELECT entity_type, id, attrs FROM universal.entities WHERE entity_type = 'InventoryRow' LIMIT 10;"
```

### 7.5 Neo4j — nodes labeled `CrudEntity`

**Via Docker** (no local `cypher-shell` required; password must match **`.env`** / compose, e.g. `neo4j` / `password`):

```bash
cd /path/to/univeral-db
docker compose exec neo4j cypher-shell -u neo4j -p password \
  "MATCH (n:CrudEntity { entityType: 'SocialNode' }) RETURN n.entityId, n.attrsJson LIMIT 10;"
```

**Or** open **Neo4j Browser** at `http://localhost:7474`, sign in, then paste this **one block** (not into the shell):

```cypher
MATCH (n:CrudEntity { entityType: 'SocialNode' })
RETURN n.entityId, n.attrsJson
LIMIT 10;
```

`attrsJson` is a serialized JSON string of `attrs`.

### 7.6 InfluxDB 2 — measurement `crud_entity`

Points use measurement **`crud_entity`**, tags **`etype`**, **`eid`**, field **`payload`** (JSON string). Match **`eid`** to your **`Telemetry`** **`result.id`** from the API.

**Via Docker** (`influx` CLI inside the `influxdb` service; **token** / **org** must match **`.env`** — defaults below match `docker-compose` + `.env.example`):

```bash
cd /path/to/univeral-db
docker compose exec influxdb influx query \
'from(bucket: "crud")
  |> range(start: -7d)
  |> filter(fn: (r) => r._measurement == "crud_entity" and r.etype == "Telemetry")
  |> filter(fn: (r) => r._field == "payload")
  |> last()' \
  --host http://127.0.0.1:8086 --org universal --token "dev-token-change-me"
```

**Single-line** (same query, often easier to paste in **zsh**):

```bash
docker compose exec influxdb influx query 'from(bucket: "crud") |> range(start: -7d) |> filter(fn: (r) => r._measurement == "crud_entity" and r.etype == "Telemetry") |> filter(fn: (r) => r._field == "payload") |> last()' --host http://127.0.0.1:8086 --org universal --token "dev-token-change-me"
```

**Or** Influx UI → **Data Explorer** (`http://127.0.0.1:8086`): paste the multiline Flux script there.

### 7.7 Elasticsearch — index `universal_crud` (or `ELASTICSEARCH_INDEX`)

```bash
curl -sS "http://127.0.0.1:9200/universal_crud/_search?pretty" \
  -H 'Content-Type: application/json' \
  -d '{"query":{"match":{"type":"SearchDoc"}},"size":5}'
```

You should see documents whose `_source` includes `type`, `id`, and `attrs`.

### 7.8 Qdrant — collection `universal_crud` (or `QDRANT_COLLECTION`)

The REST API can **scroll** points filtered by payload `id` (your logical entity uuid):

```bash
curl -sS "http://127.0.0.1:6333/collections/universal_crud/points/scroll" \
  -H 'Content-Type: application/json' \
  -d '{
    "filter": {
      "must": [
        { "key": "id", "match": { "value": "PASTE_VECTORITEM_UUID_FROM_API" } }
      ]
    },
    "limit": 1,
    "with_payload": true
  }' | jq .
```

`payload` should echo `type`, `id`, and `attrs`.

---

## 8. Talking points for the demo (short)

1. **Single API surface** — clients always **`POST /crud`**; storage diversity is an implementation detail.
2. **Explicit routing** — `ENTITY_ROUTING` in `src/config/routing.ts` maps product types to engines.
3. **Operational** — **`GET /ready`** for dependencies; **`pnpm run smoke`** before a release or after infra changes.
4. **Proof** — Live create, then show the row/key/document/point in the real system (section 7).

---

## 9. Troubleshooting (during the live demo)

| Symptom | What to check |
|---------|----------------|
| `INTERNAL` on one `type` only | **`/ready`** for that backend; app logs in the terminal running Nest. |
| Elasticsearch errors after client upgrade | Use **Elasticsearch JS client major version** that matches the cluster (this project uses **v8** client against **Elasticsearch 8** in Docker). |
| Cassandra fails at startup | Container may still be initializing; the service retries connect; wait and retry **`/ready`**. |
| `cqlsh` / `cypher-shell` / `influx` not found on Mac | Use **`docker compose exec <service> …`** from the repo directory (section **7.0**, **7.4–7.6**), or use each product’s **web UI**. |
| Cypher or Flux errors in **zsh** | Those languages only run in **Neo4j Browser**, **Influx Explorer**, or **`docker compose exec`**, not in the terminal as raw lines. |

---

*Generated for team showcase — align ports and credentials with your local `.env` and `docker-compose.yml`.*
