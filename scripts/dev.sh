#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Install Docker Desktop, start it, then run pnpm dev again."
  exit 1
fi

if [[ ! -f apps/api/.env.local || ! -f apps/mobile/.env.local ]]; then
  echo "Copy apps/api/.env.local.example and apps/mobile/.env.local.example to .env.local."
  echo "Then run pnpm dev once so Supabase prints keys, paste them from \`supabase status\`, and run pnpm dev again."
fi

supabase start
supabase db reset

if ! grep -q '^SUPABASE_ANON_KEY=.\+' apps/api/.env.local 2>/dev/null \
  || ! grep -q '^EXPO_PUBLIC_SUPABASE_ANON_KEY=.\+' apps/mobile/.env.local 2>/dev/null; then
  echo
  echo "Local Supabase is up. Copy the anon and service_role keys from:"
  echo "  supabase status"
  echo "into apps/api/.env.local and apps/mobile/.env.local, then run pnpm dev again."
  supabase status || true
  exit 1
fi

pnpm --filter @mama/api dev &
api_pid=$!
pnpm --filter @mama/mobile start &
mobile_pid=$!

cleanup() {
  kill "$api_pid" "$mobile_pid" 2>/dev/null || true
}
trap cleanup EXIT INT TERM
wait
