#!/usr/bin/env bash
# Local stack. Expo stays in the foreground so its keyboard commands work.
# The API is a separate process group and is stopped when this script exits.
set -euo pipefail
set -m

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=dev-lib.sh
# shellcheck source-path=SCRIPTDIR
source "$root/scripts/dev-lib.sh"
cd "$root"

mode="simulator"
dry_run=0
for arg in "$@"; do
  case "$arg" in
    --phone) mode="phone" ;;
    --dry-run) dry_run=1 ;;
    -h | --help)
      echo "Usage: scripts/dev.sh [--phone] [--dry-run]"
      exit 0
      ;;
    *)
      echo "Unknown argument: $arg" >&2
      echo "Usage: scripts/dev.sh [--phone] [--dry-run]" >&2
      exit 2
      ;;
  esac
done

api_pid=""
trap 'stop_group "$api_pid"' EXIT

lan_ip=""
if [[ "$mode" == "phone" ]]; then
  if ! lan_ip="$(detect_lan_ip)"; then
    missing_lan_message >&2
    exit 1
  fi
fi

api_port="$(api_listen_port)"
supabase_port="$(supabase_listen_port)"

if [[ "$dry_run" -eq 1 ]]; then
  echo "mode=${mode}"
  echo "expo=foreground"
  if [[ "$mode" == "phone" ]]; then
    echo "expo_args=--lan"
    echo "EXPO_PUBLIC_SUPABASE_URL=http://${lan_ip}:${supabase_port}"
    echo "EXPO_PUBLIC_API_URL=http://${lan_ip}:${api_port}"
    echo "SUPABASE_PUBLIC_URL=http://${lan_ip}:${supabase_port}"
  else
    echo "expo_args="
  fi
  echo "api=background"
  echo "api_host=0.0.0.0"
  echo "api_port=${api_port}"
  echo "cleanup=process-group"
  echo "env_files=unchanged"
  exit 0
fi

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

mkdir -p .dev
# Phone mode sets the public storage origin for this process only, so signed
# upload URLs match EXPO_PUBLIC_SUPABASE_URL. The file is not written.
# An empty assignment would block a value already in .env.local, so simulator
# mode does not set the variable.
if [[ "$mode" == "phone" ]]; then
  SUPABASE_PUBLIC_URL="http://${lan_ip}:${supabase_port}" HOST=0.0.0.0 \
    pnpm --filter @mama/api dev </dev/null >.dev/api.log 2>&1 &
else
  HOST=0.0.0.0 pnpm --filter @mama/api dev </dev/null >.dev/api.log 2>&1 &
fi
api_pid=$!

if ! wait_for_port "$api_port" "$api_pid"; then
  exit 1
fi

if [[ "$mode" == "phone" ]]; then
  cat <<EOF

הטלפון והמחשב על אותו Wi-Fi.
Supabase: http://${lan_ip}:${supabase_port}
API: http://${lan_ip}:${api_port}
הכתובות האלה חיות רק בהרצה הזו. קבצי .env.local נשארים כמו שהם.
לעצירה: Ctrl+C
Phone and computer are on the same Wi-Fi. Ctrl+C stops Expo and the API.

EOF
  # Foreground. The URL overrides apply only to this process.
  EXPO_PUBLIC_SUPABASE_URL="http://${lan_ip}:${supabase_port}" \
    EXPO_PUBLIC_API_URL="http://${lan_ip}:${api_port}" \
    pnpm --filter @mama/mobile start --lan
else
  echo "Expo is in this window. w, i, a, and r work. Ctrl+C stops the API too."
  # Foreground, so Expo keeps the terminal and keyboard commands stay on.
  pnpm --filter @mama/mobile start
fi
