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
