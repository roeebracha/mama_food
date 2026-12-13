import { isIP } from "node:net";
import { lookup as dnsLookup } from "node:dns/promises";

import { sourceUrlSchema } from "@mama/shared";

/**
 * Whether the server may fetch an address the cook sent. The shape of the URL
 * is checked by `sourceUrlSchema` in packages/shared; this is the other half,
 * and it exists because the server sits inside our network: a page it fetches
 * on request is a way to reach addresses the cook cannot (SSRF). See ADR-026.
 *
 * Nothing here trusts the host name. Every address the name resolves to is
 * checked, and the check runs again on every redirect hop, because a public
 * name can answer with a private address, or point at one later.
 */
export type AddressRefusal =
  | "not-web"
  | "port-not-web"
  | "host-not-public"
  | "host-unknown";

export type AddressVerdict = { ok: true; url: URL } | { ok: false; reason: AddressRefusal };

const WEB_PORTS = new Set(["", "80", "443"]);

/** Names that never leave the machine or the local network. */
const LOCAL_SUFFIXES = [".local", ".localhost", ".internal", ".home.arpa", ".lan"];

function hostIsLocalName(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (host === "localhost" || host === "") {
    return true;
  }
  return LOCAL_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/**
 * Address ranges a page fetch must never reach, as [address, prefix length].
 * The check runs on bytes, never on the text of an address: IPv6 has many
 * spellings of the same address (compressed, expanded, mixed with a dotted
 * IPv4 tail, or the hex form WHATWG URL and DNS hand back, such as
 * ::ffff:7f00:1), and text matching misses some of them.
 */
type Range = readonly [address: string, prefix: number];

const IPV4_BLOCKED: readonly Range[] = [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, including the cloud metadata address
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation (TEST-NET-1)
  ["192.88.99.0", 24], // 6to4 relay anycast
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation (TEST-NET-2)
  ["203.0.113.0", 24], // documentation (TEST-NET-3)
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, up to the broadcast address 255.255.255.255
];

const IPV6_BLOCKED: readonly Range[] = [
  ["::", 96], // unspecified, loopback, and the deprecated IPv4-compatible form
  ["::ffff:0:0:0", 96], // IPv4-translated (SIIT): carries an IPv4 address we would not see
  ["64:ff9b::", 96], // NAT64: reaches an IPv4 address we would not see
  ["64:ff9b:1::", 48], // local-use NAT64
  ["100::", 64], // discard-only
  ["2001::", 23], // IETF protocol assignments, including Teredo (2001::/32)
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4: carries an IPv4 address we would not see
  ["3fff::", 20], // documentation
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["fec0::", 10], // deprecated site-local
  ["ff00::", 8], // multicast
];

/** The IPv4-mapped range, ::ffff:0:0/96. Its address is judged by the IPv4 it carries. */
const IPV4_MAPPED_PREFIX = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff];

function parseIpv4(address: string): number[] | null {
  const parts = address.split(".");
  if (parts.length !== 4) {
    return null;
  }
  const bytes: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const value = Number(part);
    if (value > 255) {
      return null;
    }
    bytes.push(value);
  }
  return bytes;
}

/** Sixteen bytes for an IPv6 address in any spelling, or null if it is not one. */
function parseIpv6(address: string): number[] | null {
  const text = (address.split("%")[0] ?? "").toLowerCase();
  const halves = text.split("::");
  if (halves.length > 2) {
    return null;
  }
  const toGroups = (part: string): number[] | null => {
    if (part === "") {
      return [];
    }
    const groups: number[] = [];
    const pieces = part.split(":");
    for (const [index, piece] of pieces.entries()) {
      if (index === pieces.length - 1 && piece.includes(".")) {
        const tail = parseIpv4(piece); // ::ffff:127.0.0.1 and similar
        if (!tail) {
          return null;
        }
        groups.push(tail[0]! * 256 + tail[1]!, tail[2]! * 256 + tail[3]!);
        continue;
      }
      if (!/^[0-9a-f]{1,4}$/.test(piece)) {
        return null;
      }
      groups.push(Number.parseInt(piece, 16));
    }
    return groups;
  };
  const head = toGroups(halves[0] ?? "");
  const tail = halves.length === 2 ? toGroups(halves[1] ?? "") : [];
  if (!head || !tail) {
    return null;
  }
  let groups: number[];
  if (halves.length === 2) {
    const missing = 8 - head.length - tail.length;
    if (missing < 1) {
      return null; // "::" stands for at least one group
    }
    groups = [...head, ...new Array<number>(missing).fill(0), ...tail];
  } else {
    groups = head;
  }
  if (groups.length !== 8) {
    return null;
  }
  return groups.flatMap((group) => [group >> 8, group & 0xff]);
}

function inRange(bytes: readonly number[], [network, prefix]: Range): boolean {
  const base = network.includes(":") ? parseIpv6(network) : parseIpv4(network);
  if (!base) {
    throw new Error("page-address: bad range " + network);
  }
  const whole = Math.floor(prefix / 8);
  for (let index = 0; index < whole; index += 1) {
    if (bytes[index] !== base[index]) {
      return false;
    }
  }
  const rest = prefix % 8;
  if (rest === 0) {
    return true;
  }
  const mask = (0xff << (8 - rest)) & 0xff;
  return ((bytes[whole] ?? 0) & mask) === ((base[whole] ?? 0) & mask);
}

function ipv4BytesArePublic(bytes: readonly number[]): boolean {
  return !IPV4_BLOCKED.some((range) => inRange(bytes, range));
}

function ipv6BytesArePublic(bytes: readonly number[]): boolean {
  if (IPV4_MAPPED_PREFIX.every((value, index) => bytes[index] === value)) {
    return ipv4BytesArePublic(bytes.slice(12));
  }
  return !IPV6_BLOCKED.some((range) => inRange(bytes, range));
}

export function addressIsPublic(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const bytes = parseIpv4(address);
    return bytes !== null && ipv4BytesArePublic(bytes);
  }
  if (family === 6) {
    const bytes = parseIpv6(address);
    return bytes !== null && ipv6BytesArePublic(bytes);
  }
  return false;
}

/**
 * The checks that need no network: shape, port, and a host that is already an
 * address or a name that cannot be public. A `true` here is not permission to
 * fetch; `resolvePublicAddresses` still has to agree.
 */
export function checkWebAddress(value: string): AddressVerdict {
  const shape = sourceUrlSchema.safeParse(value);
  if (!shape.success) {
    return { ok: false, reason: "not-web" };
  }
  let url: URL;
  try {
    url = new URL(shape.data);
  } catch {
    return { ok: false, reason: "not-web" };
  }
  if (!WEB_PORTS.has(url.port)) {
    return { ok: false, reason: "port-not-web" };
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (hostIsLocalName(hostname)) {
    return { ok: false, reason: "host-not-public" };
  }
  if (isIP(hostname) !== 0 && !addressIsPublic(hostname)) {
    return { ok: false, reason: "host-not-public" };
  }
  return { ok: true, url };
}

export type HostLookup = (hostname: string) => Promise<{ address: string }[]>;

const lookupBoth: HostLookup = (hostname) => dnsLookup(hostname, { all: true, verbatim: true });

/**
 * Resolves the host and refuses unless every address it answers with is
 * public. Every address, not the first: a name that answers with one public
 * and one private address must not get through, because which one the fetch
 * connects to is not ours to choose.
 */
export async function resolvePublicAddresses(
  url: URL,
  lookup: HostLookup = lookupBoth,
): Promise<{ ok: true; addresses: string[] } | { ok: false; reason: AddressRefusal }> {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(hostname) !== 0) {
    return addressIsPublic(hostname)
      ? { ok: true, addresses: [hostname] }
      : { ok: false, reason: "host-not-public" };
  }
  let answers: { address: string }[];
  try {
    answers = await lookup(hostname);
  } catch {
    return { ok: false, reason: "host-unknown" };
  }
  const addresses = answers.map((answer) => answer.address);
  if (addresses.length === 0) {
    return { ok: false, reason: "host-unknown" };
  }
  if (!addresses.every(addressIsPublic)) {
    return { ok: false, reason: "host-not-public" };
  }
  return { ok: true, addresses };
}
