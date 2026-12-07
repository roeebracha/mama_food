#!/usr/bin/env bash
set -euo pipefail
set -m

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=dev-lib.sh
# shellcheck source-path=SCRIPTDIR
source "$root/scripts/dev-lib.sh"
cd "$root"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

assert_eq() {
  local got="$1" want="$2" label="$3"
  if [[ "$got" != "$want" ]]; then
    fail "${label}: got '${got}' want '${want}'"
  fi
}

is_private_ipv4 "10.1.2.3" || fail "10.x should be private"
is_private_ipv4 "192.168.1.20" || fail "192.168 should be private"
is_private_ipv4 "172.16.0.1" || fail "172.16 should be private"
is_private_ipv4 "172.31.255.255" || fail "172.31 should be private"
if is_private_ipv4 "172.32.0.1"; then fail "172.32 is not private"; fi
if is_private_ipv4 "127.0.0.1"; then fail "loopback is not a LAN address"; fi
if is_private_ipv4 "8.8.8.8"; then fail "public address"; fi
if is_private_ipv4 "192.168.1.256"; then fail "octet 256"; fi
if is_private_ipv4 ""; then fail "empty"; fi
if is_private_ipv4 "not-an-ip"; then fail "text"; fi

iface_is_tunnel utun4 || fail "utun is a tunnel"
iface_is_tunnel docker0 || fail "docker0 is a tunnel"
if iface_is_tunnel en0; then fail "en0 is not a tunnel"; fi
assert_eq "$(first_private_ipv4 "203.0.113.8" "" "192.168.1.9")" "192.168.1.9" "skip public"
assert_eq "$(first_private_ipv4 "10.8.0.2" "192.168.1.9")" "10.8.0.2" "first private wins"
if first_private_ipv4 "" "8.8.8.8" >/dev/null; then fail "no private candidate"; fi

assert_eq "$(MAMA_DEV_LAN_IP=192.168.1.42 detect_lan_ip)" "192.168.1.42" "override"
if MAMA_DEV_LAN_IP=8.8.8.8 detect_lan_ip >/dev/null; then
  fail "public override must be rejected"
fi
if MAMA_DEV_LAN_IP=127.0.0.1 detect_lan_ip >/dev/null; then
  fail "loopback override must be rejected"
fi

message="$(missing_lan_message)"
[[ "$message" == *"לא מצאתי"* ]] || fail "hebrew missing-lan message"
[[ "$message" == *"Could not find"* ]] || fail "english missing-lan message"

assert_eq "$(port_of_url "http://127.0.0.1:54321" 1)" "54321" "url port"
assert_eq "$(port_of_url "" 3001)" "3001" "fallback port"
assert_eq "$(port_of_url 'http://127.0.0.1:3001' 1)" "3001" "api url port"

api_backup="$(mktemp)"
mobile_backup="$(mktemp)"
api_existed=0
mobile_existed=0
if [[ -f apps/api/.env.local ]]; then
  api_existed=1
  cp apps/api/.env.local "$api_backup"
fi
if [[ -f apps/mobile/.env.local ]]; then
  mobile_existed=1
  cp apps/mobile/.env.local "$mobile_backup"
fi

restore_env() {
  if [[ "$api_existed" -eq 1 ]]; then
    cp "$api_backup" apps/api/.env.local
  else
    rm -f apps/api/.env.local
  fi
  if [[ "$mobile_existed" -eq 1 ]]; then
    cp "$mobile_backup" apps/mobile/.env.local
  else
    rm -f apps/mobile/.env.local
  fi
  rm -f "$api_backup" "$mobile_backup"
}
trap restore_env EXIT

cat >apps/api/.env.local <<'EOF'
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=TEST_ANON_KEY_SHOULD_NOT_PRINT
SUPABASE_SERVICE_ROLE_KEY=TEST_SERVICE_ROLE_SHOULD_NOT_PRINT
PORT=3999
EOF
cat >apps/mobile/.env.local <<'EOF'
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399
EXPO_PUBLIC_SUPABASE_ANON_KEY=TEST_ANON_KEY_SHOULD_NOT_PRINT
EXPO_PUBLIC_API_URL=http://127.0.0.1:3001
EOF

api_sum_before="$(cksum apps/api/.env.local)"
mobile_sum_before="$(cksum apps/mobile/.env.local)"

phone_out="$(MAMA_DEV_LAN_IP=192.168.1.42 bash scripts/dev.sh --phone --dry-run)"
assert_eq "$(printf '%s\n' "$phone_out" | awk -F= '/^mode=/{print $2}')" "phone" "mode"
assert_eq "$(printf '%s\n' "$phone_out" | awk -F= '/^expo=/{print $2}')" "foreground" "expo"
assert_eq "$(printf '%s\n' "$phone_out" | awk -F= '/^expo_args=/{print $2}')" "--lan" "lan"
assert_eq "$(printf '%s\n' "$phone_out" | awk -F= '/^EXPO_PUBLIC_SUPABASE_URL=/{print $2}')" "http://192.168.1.42:54399" "supabase url"
assert_eq "$(printf '%s\n' "$phone_out" | awk -F= '/^EXPO_PUBLIC_API_URL=/{print $2}')" "http://192.168.1.42:3999" "api url uses PORT"
assert_eq "$(printf '%s\n' "$phone_out" | awk -F= '/^SUPABASE_PUBLIC_URL=/{print $2}')" "http://192.168.1.42:54399" "signed upload host matches supabase"
assert_eq "$(printf '%s\n' "$phone_out" | awk -F= '/^env_files=/{print $2}')" "unchanged" "unchanged flag"
if printf '%s\n' "$phone_out" | grep -q 'TEST_ANON_KEY_SHOULD_NOT_PRINT\|TEST_SERVICE_ROLE'; then
  fail "dry run printed a key"
fi

sim_out="$(bash scripts/dev.sh --dry-run)"
assert_eq "$(printf '%s\n' "$sim_out" | awk -F= '/^mode=/{print $2}')" "simulator" "simulator mode"
if printf '%s\n' "$sim_out" | grep -q '^EXPO_PUBLIC_\|^SUPABASE_PUBLIC_URL='; then
  fail "simulator dry run must not rewrite public urls"
fi

assert_eq "$(cksum apps/api/.env.local)" "$api_sum_before" "api env untouched"
assert_eq "$(cksum apps/mobile/.env.local)" "$mobile_sum_before" "mobile env untouched"

# public override fails before docker
set +e
MAMA_DEV_LAN_IP=8.8.8.8 bash scripts/dev.sh --phone --dry-run >"$api_backup.out" 2>"$api_backup.err"
status=$?
set -e
[[ "$status" -eq 1 ]] || fail "public ip should exit 1, got ${status}"
grep -q "לא מצאתי" "$api_backup.err" || fail "stderr hebrew"
grep -q "Could not find" "$api_backup.err" || fail "stderr english"
rm -f "$api_backup.out" "$api_backup.err"

if bash scripts/dev.sh --nope >/dev/null 2>&1; then
  fail "unknown arg should fail"
fi

if grep -E '@mama/mobile start.*&' scripts/dev.sh >/dev/null; then
  fail "expo must not be backgrounded"
fi
if grep -E 'mobile start -- --lan' scripts/dev.sh >/dev/null; then
  fail "pnpm keeps a leading -- so expo would not see --lan"
fi
grep -q 'mobile start --lan' scripts/dev.sh || fail "phone mode must pass --lan to expo"

# Process-group cleanup: a background leader and its child both die.
group_dir="$(mktemp -d)"
bash -c 'sleep 30 & echo $! > "'"$group_dir"'/child"; wait' &
leader=$!
sleep 0.2
child="$(cat "$group_dir/child")"
stop_group "$leader"
if kill -0 -- "$leader" 2>/dev/null; then
  fail "group leader still alive"
fi
# TERM is asynchronous. A child can still be alive for a moment after the leader is gone.
for _ in {1..25}; do
  kill -0 -- "$child" 2>/dev/null || break
  sleep 0.1
done
if kill -0 -- "$child" 2>/dev/null; then
  kill -KILL -- "$child" 2>/dev/null || true
  fail "child survived stop_group"
fi
rm -rf "$group_dir"

# Ctrl+C runs the EXIT trap, which stops the background group.
int_dir="$(mktemp -d)"
cat >"$int_dir/wrap.sh" <<EOF
#!/usr/bin/env bash
set -euo pipefail
set -m
source "$root/scripts/dev-lib.sh"
api_pid=""
trap 'stop_group "\$api_pid"' EXIT
bash -c 'sleep 60 & echo \$! > "$int_dir/child"; wait' &
api_pid=\$!
sleep 60
EOF
chmod +x "$int_dir/wrap.sh"
bash "$int_dir/wrap.sh" &
wrap=$!
for _ in {1..20}; do
  [[ -f "$int_dir/child" ]] && break
  sleep 0.1
done
[[ -f "$int_dir/child" ]] || fail "wrapper did not start"
# Ctrl+C goes to the foreground process group, not the API's group.
kill -INT -- "-${wrap}" 2>/dev/null || kill -INT -- "$wrap" 2>/dev/null || true
wait "$wrap" 2>/dev/null || true
int_child="$(cat "$int_dir/child")"
for _ in {1..25}; do
  kill -0 -- "$int_child" 2>/dev/null || break
  sleep 0.1
done
if kill -0 -- "$int_child" 2>/dev/null; then
  kill -KILL -- "-${wrap}" 2>/dev/null || kill -KILL -- "$int_child" 2>/dev/null || true
  fail "child survived SIGINT"
fi
rm -rf "$int_dir"

git check-ignore -q .supabase/config.toml || fail "root .supabase/ should be ignored"
if git check-ignore -q supabase/config.jsonc; then
  fail "committed supabase/ config must stay tracked"
fi
git check-ignore -q secrets/local.pem || fail "*.pem"
git check-ignore -q id_rsa || fail "id_rsa"
git check-ignore -q id_rsa.pub || fail "id_rsa.pub"
git check-ignore -q keys/service-account.json || fail "service-account.json"
git check-ignore -q foo-service-account-prod.json || fail "service-account infix"

echo "dev-lib tests ok"
