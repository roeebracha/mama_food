#!/usr/bin/env bash
# Helpers for scripts/dev.sh. No Docker, no network listeners, no writes to env files.

is_private_ipv4() {
  local ip="${1:-}" a b c d
  [[ "$ip" =~ ^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$ ]] || return 1
  a="${BASH_REMATCH[1]}"
  b="${BASH_REMATCH[2]}"
  c="${BASH_REMATCH[3]}"
  d="${BASH_REMATCH[4]}"
  if ((10#$a > 255 || 10#$b > 255 || 10#$c > 255 || 10#$d > 255)); then
    return 1
  fi
  if ((10#$a == 10 || (10#$a == 192 && 10#$b == 168))); then
    return 0
  fi
  ((10#$a == 172 && 10#$b >= 16 && 10#$b <= 31))
}

# Tunnels and virtual bridges are not the Wi-Fi the phone is on.
iface_is_tunnel() {
  case "${1:-}" in
    utun* | ipsec* | ppp* | gif* | stf* | tun* | tap* | wg* | tailscale* | zt* | docker* | br-* | veth*)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

# First private address in the argument list. Empty and public values are skipped.
first_private_ipv4() {
  local ip
  for ip in "$@"; do
    if is_private_ipv4 "$ip"; then
      printf '%s\n' "$ip"
      return 0
    fi
  done
  return 1
}

# macOS: hardware ports (Wi-Fi, Ethernet) before the default route, so a VPN
# utun address does not hide en0.
darwin_lan_ip() {
  local iface="" ip="" candidates=()
  if command -v networksetup >/dev/null 2>&1; then
    while IFS= read -r iface; do
      [[ -z "$iface" ]] && continue
      if iface_is_tunnel "$iface"; then
        continue
      fi
      ip="$(ipconfig getifaddr "$iface" 2>/dev/null || true)"
      candidates+=("$ip")
    done < <(networksetup -listallhardwareports 2>/dev/null | awk '/Device:/{print $2}')
  fi
  for iface in en0 en1; do
    ip="$(ipconfig getifaddr "$iface" 2>/dev/null || true)"
    candidates+=("$ip")
  done
  iface="$(route -n get default 2>/dev/null | awk '/interface:/{print $2; exit}' || true)"
  if [[ -n "$iface" ]] && ! iface_is_tunnel "$iface"; then
    ip="$(ipconfig getifaddr "$iface" 2>/dev/null || true)"
    candidates+=("$ip")
  fi
  first_private_ipv4 "${candidates[@]}" || true
}

# Other systems: default-route source, unless that interface is a tunnel.
linux_lan_ip() {
  local ip="" iface=""
  if command -v ip >/dev/null 2>&1; then
    iface="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{
      for (i = 1; i <= NF; i++) if ($i == "dev") { print $(i + 1); exit }
    }' || true)"
    ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{
      for (i = 1; i <= NF; i++) if ($i == "src") { print $(i + 1); exit }
    }' || true)"
    if iface_is_tunnel "$iface" || ! is_private_ipv4 "$ip"; then
      ip="$(ip -4 -o addr show scope global 2>/dev/null | awk '
        $2 ~ /^(lo|docker|br-|veth|tun|tap|wg|tailscale|zt)/ { next }
        { split($4, a, "/"); print a[1]; exit }
      ' || true)"
    fi
  fi
  if ! is_private_ipv4 "$ip"; then
    ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  fi
  if is_private_ipv4 "$ip"; then
    printf '%s\n' "$ip"
  fi
}

# Prints one private IPv4, or returns 1. MAMA_DEV_LAN_IP overrides detection
# for tests. A public or loopback override is rejected.
detect_lan_ip() {
  local ip=""
  if [[ -n "${MAMA_DEV_LAN_IP:-}" ]]; then
    ip="$MAMA_DEV_LAN_IP"
  elif [[ "$(uname -s)" == "Darwin" ]]; then
    ip="$(darwin_lan_ip || true)"
  else
    ip="$(linux_lan_ip || true)"
  fi
  if is_private_ipv4 "$ip"; then
    printf '%s\n' "$ip"
    return 0
  fi
  return 1
}

missing_lan_message() {
  cat <<'EOF'
לא מצאתי כתובת Wi-Fi של המחשב. חבר את המחשב לאותה רשת של הטלפון, ואז הרץ שוב: pnpm dev:phone
Could not find this computer's LAN address. Connect it to the same Wi-Fi as the phone, then run: pnpm dev:phone
EOF
}

env_file_value() {
  local file="$1" key="$2" line="" first last
  if [[ -f "$file" ]]; then
    line="$(grep -E "^${key}=" "$file" | tail -n 1 || true)"
  fi
  line="${line#"${key}="}"
  line="${line%$'\r'}"
  if [[ ${#line} -ge 2 ]]; then
    first="${line:0:1}"
    last="${line: -1}"
    if [[ "$first" == "$last" && ("$first" == '"' || "$first" == "'") ]]; then
      line="${line:1:${#line}-2}"
    fi
  fi
  printf '%s\n' "$line"
}

port_of_url() {
  local url="${1:-}" fallback="$2"
  if [[ "$url" =~ :([0-9]+)$ ]]; then
    printf '%s\n' "${BASH_REMATCH[1]}"
    return 0
  fi
  printf '%s\n' "$fallback"
}

api_listen_port() {
  local from_file url
  from_file="$(env_file_value "apps/api/.env.local" "PORT")"
  if [[ "$from_file" =~ ^[0-9]+$ ]]; then
    printf '%s\n' "$from_file"
    return 0
  fi
  url="$(env_file_value "apps/mobile/.env.local" "EXPO_PUBLIC_API_URL")"
  port_of_url "$url" 3001
}

supabase_listen_port() {
  local url
  url="$(env_file_value "apps/mobile/.env.local" "EXPO_PUBLIC_SUPABASE_URL")"
  if [[ -z "$url" ]]; then
    url="$(env_file_value "apps/api/.env.local" "SUPABASE_URL")"
  fi
  port_of_url "$url" 54321
}

# Signal pid and every process it spawned, deepest first.
# Used when pid is not a process-group leader, which is what happens when bash
# job control cannot claim the terminal (GitHub Actions, no tty).
signal_descendants() {
  local signal="$1" pid="$2" child
  local children=""
  children="$(pgrep -P "$pid" 2>/dev/null || true)"
  for child in $children; do
    signal_descendants "$signal" "$child"
  done
  kill "-${signal}" -- "$pid" 2>/dev/null || true
}

# pid is the API process started in the background. With job control it leads
# its own process group. Without a terminal it does not, so the group signal
# misses its children and we walk them instead.
stop_group() {
  local pid="${1:-}"
  if [[ -z "$pid" ]]; then
    return 0
  fi
  if ! kill -0 -- "$pid" 2>/dev/null; then
    return 0
  fi
  if kill -0 -- "-${pid}" 2>/dev/null; then
    kill -TERM -- "-${pid}" 2>/dev/null || true
  else
    signal_descendants TERM "$pid"
  fi
  wait "$pid" 2>/dev/null || true
}

port_is_open() {
  local port="$1"
  node -e 'const n=require("net"); const p=Number(process.argv[1]); const s=n.connect({port:p,host:"127.0.0.1"}); const done=(code)=>{s.destroy(); process.exit(code)}; s.setTimeout(200); s.on("connect",()=>done(0)); s.on("timeout",()=>done(1)); s.on("error",()=>done(1));' "$port"
}

wait_for_port() {
  local port="$1" pid="$2" _
  for _ in {1..40}; do
    if ! kill -0 -- "$pid" 2>/dev/null; then
      echo "The API process exited before it opened port ${port}." >&2
      echo "Last lines of .dev/api.log:" >&2
      tail -n 40 .dev/api.log >&2 || true
      return 1
    fi
    if port_is_open "$port"; then
      return 0
    fi
    sleep 0.5
  done
  echo "The API did not open port ${port}. See .dev/api.log" >&2
  tail -n 40 .dev/api.log >&2 || true
  return 1
}
