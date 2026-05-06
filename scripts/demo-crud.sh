#!/usr/bin/env bash
# Demo curls against local gateway (default http://localhost:3000)
BASE="${1:-http://localhost:3000}"

set -e
echo "=== health ==="
curl -sS "$BASE/health" | jq .

echo "=== ready ==="
curl -sS "$BASE/ready" | jq .

echo "=== create User (SQL) ==="
curl -sS -X POST "$BASE/crud" -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"User","attrs":{"email":"demo@example.com"}}' | jq .

ID=$(curl -sS -X POST "$BASE/crud" -H 'Content-Type: application/json' \
  -d '{"op":"create","type":"Sandbox","attrs":{"x":1}}' | jq -r '.result.id')
echo "=== get Sandbox $ID (memory) ==="
curl -sS -X POST "$BASE/crud" -H 'Content-Type: application/json' \
  -d "{\"op\":\"get\",\"type\":\"Sandbox\",\"id\":\"$ID\"}" | jq .

echo "=== unknown type (validation) ==="
curl -sS -X POST "$BASE/crud" -H 'Content-Type: application/json' \
  -d '{"op":"get","type":"UnknownType","id":"1"}' | jq .
