import { describe, expect, it } from "vitest";

import { addressIsPublic, checkWebAddress, resolvePublicAddresses } from "./page-address";

describe("addressIsPublic", () => {
  it("refuses the addresses a page fetch must never reach", () => {
    for (const address of [
      "127.0.0.1",
      "127.1.2.3",
      "0.0.0.0",
      "10.0.0.5",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254", // the cloud metadata address
      "100.64.0.1",
      "198.18.0.1",
      "224.0.0.1",
      "255.255.255.255",
      "::1",
      "::",
      "fd00::1",
      "fc00::1",
      "fe80::1",
      "ff02::1",
      "::ffff:169.254.169.254",
      "64:ff9b::169.254.169.254",
      "2002:a00:1::1",
      "not-an-address",
    ]) {
      expect(addressIsPublic(address), address).toBe(false);
    }
  });

  it("allows an ordinary public address", () => {
    for (const address of ["93.184.216.34", "8.8.8.8", "172.32.0.1", "192.167.1.1", "2606:2800:220:1::1"]) {
      expect(addressIsPublic(address), address).toBe(true);
    }
  });
});

describe("checkWebAddress", () => {
  it("accepts a plain web page and keeps its normalized form", () => {
    const verdict = checkWebAddress("https://example.com/מתכון");
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.url.hostname).toBe("example.com");
    }
  });

  it("refuses anything that is not a web address", () => {
    for (const value of ["", "ftp://example.com", "file:///etc/passwd", "example.com"]) {
      const verdict = checkWebAddress(value);
      expect(verdict.ok, value).toBe(false);
      if (!verdict.ok) {
        expect(verdict.reason).toBe("not-web");
      }
    }
  });

  it("refuses an address that carries a user name or a password", () => {
    expect(checkWebAddress("https://user:pass@example.com/a").ok).toBe(false);
  });

  it("refuses a port that is not the web's", () => {
    const verdict = checkWebAddress("http://example.com:8080/admin");
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.reason).toBe("port-not-web");
    }
    expect(checkWebAddress("https://example.com:443/a").ok).toBe(true);
  });

  it("refuses a host that cannot be public without asking DNS", () => {
    for (const value of [
      "http://localhost/admin",
      "http://LOCALHOST./admin",
      "http://printer.local/",
      "http://db.internal/",
      "http://service.lan/",
      "http://127.0.0.1/",
      "http://169.254.169.254/latest/meta-data/",
      "http://[::1]/",
      "http://[fd00::1]/",
    ]) {
      const verdict = checkWebAddress(value);
      expect(verdict.ok, value).toBe(false);
      if (!verdict.ok) {
        expect(verdict.reason).toBe("host-not-public");
      }
    }
  });
});

describe("resolvePublicAddresses", () => {
  it("allows a name that resolves only to public addresses", async () => {
    const verdict = await resolvePublicAddresses(new URL("https://example.com/a"), async () => [
      { address: "93.184.216.34" },
      { address: "2606:2800:220:1::1" },
    ]);
    expect(verdict.ok).toBe(true);
  });

  it("refuses a name that resolves to a private address, even alongside a public one", async () => {
    const verdict = await resolvePublicAddresses(new URL("https://rebind.example/a"), async () => [
      { address: "93.184.216.34" },
      { address: "10.0.0.5" },
    ]);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.reason).toBe("host-not-public");
    }
  });

  it("refuses a name that does not resolve, or resolves to nothing", async () => {
    const failed = await resolvePublicAddresses(new URL("https://nope.example/a"), async () => {
      throw new Error("ENOTFOUND");
    });
    expect(failed.ok).toBe(false);
    if (!failed.ok) {
      expect(failed.reason).toBe("host-unknown");
    }
    const empty = await resolvePublicAddresses(new URL("https://nope.example/a"), async () => []);
    expect(empty.ok).toBe(false);
  });

  it("does not ask DNS when the host is already an address", async () => {
    let asked = false;
    const verdict = await resolvePublicAddresses(new URL("https://93.184.216.34/a"), async () => {
      asked = true;
      return [];
    });
    expect(verdict.ok).toBe(true);
    expect(asked).toBe(false);
  });
});

describe("addressIsPublic, byte-level IPv4 and IPv6 ranges", () => {
  it("refuses every IPv4 range that is not the public internet, at both edges", () => {
    for (const address of [
      "0.0.0.0", "0.255.255.255",
      "10.0.0.0", "10.255.255.255",
      "100.64.0.0", "100.127.255.255",
      "127.0.0.0", "127.255.255.255",
      "169.254.0.0", "169.254.255.255",
      "172.16.0.0", "172.31.255.255",
      "192.0.0.0", "192.0.0.255",
      "192.0.2.0", "192.0.2.255", // TEST-NET-1
      "192.168.0.0", "192.168.255.255",
      "198.18.0.0", "198.19.255.255",
      "198.51.100.0", "198.51.100.255", // TEST-NET-2
      "203.0.113.0", "203.0.113.255", // TEST-NET-3
      "224.0.0.0", "239.255.255.255",
      "240.0.0.0", "255.255.255.254", "255.255.255.255",
    ]) {
      expect(addressIsPublic(address), address).toBe(false);
    }
  });

  it("allows the addresses just outside those ranges", () => {
    for (const address of [
      "1.0.0.0", "9.255.255.255", "11.0.0.0", "100.63.255.255", "100.128.0.0",
      "126.255.255.255", "128.0.0.0", "169.253.255.255", "169.255.0.0",
      "172.15.255.255", "172.32.0.0", "192.0.1.1", "192.0.3.0", "192.167.255.255",
      "192.169.0.0", "198.17.255.255", "198.20.0.0", "198.51.99.255", "198.51.101.0",
      "203.0.112.255", "203.0.114.0", "223.255.255.255",
    ]) {
      expect(addressIsPublic(address), address).toBe(true);
    }
  });

  it("judges an IPv4-mapped address by the IPv4 address inside it, in every spelling", () => {
    for (const address of [
      "::ffff:127.0.0.1",
      "::ffff:7f00:1", // the hex form URL and DNS give back
      "::ffff:7f00:0001",
      "0:0:0:0:0:ffff:7f00:1",
      "0000:0000:0000:0000:0000:ffff:127.0.0.1",
      "::FFFF:7F00:1",
      "::ffff:a9fe:a9fe", // 169.254.169.254, the metadata address
      "::ffff:169.254.169.254",
      "::ffff:a00:1", // 10.0.0.1
      "::ffff:c0a8:101", // 192.168.1.1
      "::ffff:ac10:1", // 172.16.0.1
      "::ffff:c000:201", // 192.0.2.1
      "::ffff:0:0", // 0.0.0.0
      "::ffff:ffff:ffff", // broadcast
      "::ffff:e000:1", // multicast
    ]) {
      expect(addressIsPublic(address), address).toBe(false);
    }
    // A public IPv4 address inside the mapped form is as public as it was.
    expect(addressIsPublic("::ffff:5db8:d822")).toBe(true); // 93.184.216.34
    expect(addressIsPublic("::ffff:93.184.216.34")).toBe(true);
  });

  it("refuses NAT64, 6to4, Teredo and the IPv6 special ranges in every spelling", () => {
    for (const address of [
      "64:ff9b::7f00:1",
      "64:ff9b::127.0.0.1",
      "64:ff9b::5db8:d822", // NAT64 of a public address is still refused: we cannot see where it goes
      "64:ff9b:0:0:0:0:a9fe:a9fe",
      "64:ff9b:1::1",
      "2002:7f00:1::",
      "2002:a00:1::1",
      "2002:5db8:d822::1",
      "2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
      "2001:0:4136:e378:8000:63bf:3fff:fdd2", // Teredo
      "2001:0000::1",
      "2001:0:0:0:0:0:0:1",
      "2001:db8::1",
      "::1",
      "0:0:0:0:0:0:0:1",
      "0000:0000:0000:0000:0000:0000:0000:0001",
      "::",
      "::7f00:1", // the deprecated IPv4-compatible form
      "fc00::1",
      "fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
      "fe80::1",
      "febf::1",
      "fe80::1%eth0",
      "fec0::1",
      "ff02::1",
      "100::1",
    ]) {
      expect(addressIsPublic(address), address).toBe(false);
    }
  });

  it("refuses the IPv4-translated range ::ffff:0:0:0/96 (SIIT) in every spelling", () => {
    for (const address of [
      "::ffff:0:7f00:1",
      "::ffff:0:127.0.0.1",
      "::ffff:0:a9fe:a9fe",
      "0:0:0:0:ffff:0:7f00:1",
      "::FFFF:0:A9FE:A9FE",
      "::ffff:0:808:808", // translated from a public IPv4 address: still refused
      "::ffff:0:0:0",
    ]) {
      expect(addressIsPublic(address), address).toBe(false);
    }
    expect(checkWebAddress("http://[::ffff:0:7f00:1]/").ok).toBe(false);
    // The neighbours of the range are judged as before.
    expect(addressIsPublic("::ffff:8.8.8.8")).toBe(true);
  });

  it("allows ordinary global IPv6 addresses, including ones next to a refused range", () => {
    for (const address of [
      "2606:2800:220:1::1",
      "2001:4860:4860::8888",
      "2001:200::1", // just past 2001::/23
      "2a00:1450:4001::1",
      "2001:db9::1",
      "2003::1",
      "fe00::1",
    ]) {
      expect(addressIsPublic(address), address).toBe(true);
    }
  });

  it("refuses what is not an address at all", () => {
    for (const address of ["", "1.2.3", "1.2.3.4.5", "256.1.1.1", "::g", "1:2:3:4:5:6:7:8:9", "1::2::3"]) {
      expect(addressIsPublic(address), address).toBe(false);
    }
  });
});

describe("checkWebAddress, URLs that hide a private address behind IPv6", () => {
  it("refuses bracketed IPv6 hosts in compressed, expanded and mixed notation", () => {
    for (const value of [
      "http://[::ffff:127.0.0.1]/", // mixed notation; URL turns it into [::ffff:7f00:1]
      "http://[::ffff:7f00:1]/",
      "http://[::ffff:a9fe:a9fe]/latest/meta-data/",
      "http://[::ffff:169.254.169.254]/latest/meta-data/",
      "http://[0:0:0:0:0:ffff:7f00:1]/",
      "http://[0000:0000:0000:0000:0000:ffff:7f00:0001]/",
      "https://[::FFFF:7F00:1]/",
      "http://[::ffff:a00:1]/",
      "http://[::ffff:c0a8:101]:80/",
      "http://[64:ff9b::7f00:1]/",
      "http://[64:ff9b::a9fe:a9fe]/",
      "http://[64:ff9b::127.0.0.1]/",
      "http://[2002:7f00:1::]/",
      "http://[2002:a9fe:a9fe::1]/",
      "http://[2001:0:4136:e378:8000:63bf:3fff:fdd2]/",
      "http://[2001::1]/",
      "http://[0:0:0:0:0:0:0:1]/",
      "http://[::]/",
      "http://[fe80::1]/",
      "http://[fc00::1]/",
      "http://[fd12:3456:789a::1]/",
    ]) {
      const verdict = checkWebAddress(value);
      expect(verdict.ok, value).toBe(false);
      if (!verdict.ok) {
        expect(verdict.reason, value).toBe("host-not-public");
      }
    }
  });

  it("refuses an IPv4 host written in the forms URL normalizes, and the documentation ranges", () => {
    for (const value of [
      "http://2130706433/", // 127.0.0.1 as one number
      "http://0x7f000001/",
      "http://0177.0.0.1/",
      "http://127.1/",
      "http://192.0.2.10/",
      "http://198.51.100.10/",
      "http://203.0.113.10/",
      "http://0.0.0.0/",
      "http://100.64.0.1/",
      "http://198.18.0.1/",
      "http://240.0.0.1/",
      "http://255.255.255.255/",
    ]) {
      expect(checkWebAddress(value).ok, value).toBe(false);
    }
  });

  it("still accepts a public IPv4 or IPv6 host", () => {
    for (const value of [
      "http://93.184.216.34/",
      "https://[2606:2800:220:1::1]/",
      "http://[::ffff:5db8:d822]/", // a mapped public address stays public
    ]) {
      expect(checkWebAddress(value).ok, value).toBe(true);
    }
  });
});

describe("resolvePublicAddresses, DNS answers in IPv6 spellings", () => {
  const refused = async (address: string) =>
    resolvePublicAddresses(new URL("https://rebind.example/a"), async () => [
      { address: "93.184.216.34" },
      { address },
    ]);

  it("refuses a name whose answer is a mapped private address in hex or dotted form", async () => {
    for (const address of [
      "::ffff:7f00:1",
      "::ffff:a9fe:a9fe",
      "::ffff:127.0.0.1",
      "::ffff:a00:1",
      "0:0:0:0:0:ffff:c0a8:101",
      "64:ff9b::7f00:1",
      "2002:7f00:1::1",
      "2001:0:4136:e378:8000:63bf:3fff:fdd2",
    ]) {
      const verdict = await refused(address);
      expect(verdict.ok, address).toBe(false);
      if (!verdict.ok) {
        expect(verdict.reason, address).toBe("host-not-public");
      }
    }
  });

  it("allows a name whose answer is a mapped public address", async () => {
    const verdict = await resolvePublicAddresses(new URL("https://example.com/a"), async () => [
      { address: "::ffff:5db8:d822" },
    ]);
    expect(verdict.ok).toBe(true);
  });
});
