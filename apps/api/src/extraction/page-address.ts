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

function ipv4IsPublic(address: string): boolean {
  const parts = address.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = parts as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) {
    return false; // this host, private, loopback
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return false; // carrier-grade NAT
  }
  if (a === 169 && b === 254) {
    return false; // link-local, including the cloud metadata address
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return false; // private
  }
  if (a === 192 && (b === 168 || b === 0)) {
    return false; // private, and IETF protocol assignments
  }
  if (a === 198 && (b === 18 || b === 19)) {
    return false; // benchmarking
  }
  if (a >= 224) {
    return false; // multicast and reserved, up to 255.255.255.255
  }
  return true;
}

/** The IPv4 address an IPv6 address carries, for a mapped or NAT64 form. */
function embeddedIpv4(address: string): string | null {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped?.[1]) {
    return mapped[1];
  }
  const nat64 = /^64:ff9b::(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  return nat64?.[1] ?? null;
}

function ipv6IsPublic(address: string): boolean {
  const embedded = embeddedIpv4(address);
  if (embedded) {
    return ipv4IsPublic(embedded);
  }
  const host = address.toLowerCase().split("%")[0] ?? "";
  if (host === "::" || host === "::1") {
    return false; // unspecified, loopback
  }
  const head = host.split(":")[0] ?? "";
  const leading = Number.parseInt(head.padEnd(4, "0"), 16);
  if (Number.isNaN(leading)) {
    return false;
  }
  if ((leading & 0xfe00) === 0xfc00) {
    return false; // fc00::/7, unique local
  }
  if ((leading & 0xffc0) === 0xfe80) {
    return false; // fe80::/10, link-local
  }
  if ((leading & 0xff00) === 0xff00) {
    return false; // ff00::/8, multicast
  }
  if (host.startsWith("2002:")) {
    return false; // 6to4 carries an IPv4 address we would not see
  }
  return true;
}

export function addressIsPublic(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    return ipv4IsPublic(address);
  }
  if (family === 6) {
    return ipv6IsPublic(address);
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
