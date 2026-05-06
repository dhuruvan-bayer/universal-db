#!/usr/bin/env bash
# Requires: docker compose up -d, pnpm prisma db push, app on BASE (default http://localhost:3000)
set -euo pipefail
BASE="${1:-http://localhost:3000}"

die() { echo "FAIL: $*" >&2; exit 1; }

json_post() {
  curl -sS -X POST "$BASE/crud" -H 'Content-Type: application/json' -d "$1"
}

expect_ok() {
  local name="$1" json="$2"
  echo "$json" | jq -e '.ok == true' >/dev/null 2>&1 || die "$name: $json"
}

echo "=== GET $BASE/ready ==="
curl -sS "$BASE/ready" | jq .

echo "=== Sandbox (memory) ==="
R=$(json_post '{"op":"create","type":"Sandbox","attrs":{"probe":"m"}}')
expect_ok Sandbox "$R"
ID=$(echo "$R" | jq -r '.result.id')
R=$(json_post "{\"op\":\"get\",\"type\":\"Sandbox\",\"id\":\"$ID\"}")
expect_ok Sandbox-get "$R"

echo "=== User (PostgreSQL / Prisma) ==="
R=$(json_post '{"op":"create","type":"User","attrs":{"email":"smoke@test.local"}}')
expect_ok User "$R"
ID=$(echo "$R" | jq -r '.result.id')
R=$(json_post "{\"op\":\"get\",\"type\":\"User\",\"id\":\"$ID\"}")
expect_ok User-get "$R"

echo "=== Session (Redis) ==="
R=$(json_post '{"op":"create","type":"Session","attrs":{"tok":"x"}}')
expect_ok Session "$R"
ID=$(echo "$R" | jq -r '.result.id')
R=$(json_post "{\"op\":\"get\",\"type\":\"Session\",\"id\":\"$ID\"}")
expect_ok Session-get "$R"

echo "=== Article (MongoDB) ==="
R=$(json_post '{"op":"create","type":"Article","attrs":{"title":"smoke"}}')
expect_ok Article "$R"
ID=$(echo "$R" | jq -r '.result.id')
R=$(json_post "{\"op\":\"get\",\"type\":\"Article\",\"id\":\"$ID\"}")
expect_ok Article-get "$R"

echo "=== InventoryRow (Cassandra) ==="
R=$(json_post '{"op":"create","type":"InventoryRow","attrs":{"sku":"smoke-1"}}')
expect_ok InventoryRow "$R"
ID=$(echo "$R" | jq -r '.result.id')
R=$(json_post "{\"op\":\"get\",\"type\":\"InventoryRow\",\"id\":\"$ID\"}")
expect_ok InventoryRow-get "$R"

echo "=== SocialNode (Neo4j) ==="
R=$(json_post '{"op":"create","type":"SocialNode","attrs":{"name":"smoke"}}')
expect_ok SocialNode "$R"
ID=$(echo "$R" | jq -r '.result.id')
R=$(json_post "{\"op\":\"get\",\"type\":\"SocialNode\",\"id\":\"$ID\"}")
expect_ok SocialNode-get "$R"

echo "=== Telemetry (InfluxDB 2) ==="
R=$(json_post '{"op":"create","type":"Telemetry","attrs":{"v":42}}')
expect_ok Telemetry "$R"
ID=$(echo "$R" | jq -r '.result.id')
R=$(json_post "{\"op\":\"get\",\"type\":\"Telemetry\",\"id\":\"$ID\"}")
expect_ok Telemetry-get "$R"

echo "=== SearchDoc (Elasticsearch) ==="
R=$(json_post '{"op":"create","type":"SearchDoc","attrs":{"q":"smoke"}}')
expect_ok SearchDoc "$R"
ID=$(echo "$R" | jq -r '.result.id')
R=$(json_post "{\"op\":\"get\",\"type\":\"SearchDoc\",\"id\":\"$ID\"}")
expect_ok SearchDoc-get "$R"

echo "=== VectorItem (Qdrant) ==="
R=$(json_post '{"op":"create","type":"VectorItem","attrs":{"label":"smoke"}}')
expect_ok VectorItem "$R"
ID=$(echo "$R" | jq -r '.result.id')
R=$(json_post "{\"op\":\"get\",\"type\":\"VectorItem\",\"id\":\"$ID\"}")
expect_ok VectorItem-get "$R"

echo "=== All smoke checks passed ==="
