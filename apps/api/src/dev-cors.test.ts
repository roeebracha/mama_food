import { describe, expect, it } from "vitest";

import { isLocalOrigin } from "./dev-cors";

describe("isLocalOrigin", () => {
  it("allows the browser build on this computer and on the home network", () => {
    expect(isLocalOrigin("http://localhost:8081")).toBe(true);
    expect(isLocalOrigin("http://127.0.0.1:8081")).toBe(true);
    expect(isLocalOrigin("http://[::1]:8081")).toBe(true);
    expect(isLocalOrigin("http://192.168.1.20:8081")).toBe(true);
    expect(isLocalOrigin("http://10.0.0.5:8081")).toBe(true);
    expect(isLocalOrigin("http://172.20.1.1:8081")).toBe(true);
  });

  it("rejects any other site", () => {
    expect(isLocalOrigin("https://example.com")).toBe(false);
    expect(isLocalOrigin("http://localhost.example.com")).toBe(false);
    expect(isLocalOrigin("http://192.168.1.20.example.com")).toBe(false);
    expect(isLocalOrigin("http://172.32.0.1:8081")).toBe(false);
    expect(isLocalOrigin("null")).toBe(false);
    expect(isLocalOrigin("")).toBe(false);
  });
});
