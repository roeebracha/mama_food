import { describe, expect, it } from "vitest";
import { ZodError, z } from "zod";

import { classifyModelFailure, failureDiagnostic, failureLine } from "./failure";

function named(name: string, extra: Record<string, unknown> = {}): Error {
  return Object.assign(new Error("provider detail sk-live-secret"), { name, ...extra });
}

describe("classifyModelFailure", () => {
  it("reads a gateway authentication error", () => {
    expect(classifyModelFailure(named("GatewayAuthenticationError", { statusCode: 401 }))).toBe(
      "gateway-auth",
    );
  });

  it("reads a 401 on an error with another name", () => {
    expect(classifyModelFailure(named("APICallError", { statusCode: 401 }))).toBe("gateway-auth");
  });

  it("finds the reason on a wrapped cause", () => {
    const wrapped = new Error("outer", { cause: named("GatewayRateLimitError", { statusCode: 429 }) });
    expect(classifyModelFailure(wrapped)).toBe("gateway-rate-limit");
  });

  it("reads an unknown model", () => {
    expect(classifyModelFailure(named("GatewayModelNotFoundError", { statusCode: 404 }))).toBe(
      "model-not-found",
    );
  });

  it("reads a timeout and an abort", () => {
    expect(classifyModelFailure(named("TimeoutError"))).toBe("model-timeout");
    expect(classifyModelFailure(named("AbortError"))).toBe("model-timeout");
  });

  it("reads a schema failure", () => {
    const result = z.object({ title: z.string() }).safeParse({});
    expect(result.success).toBe(false);
    expect(classifyModelFailure(result.error as ZodError)).toBe("bad-model-output");
  });

  it("falls back to a generic model error", () => {
    expect(classifyModelFailure(new Error("boom"))).toBe("model-error");
    expect(classifyModelFailure("not an error")).toBe("model-error");
  });
});

describe("failureDiagnostic", () => {
  it("names the missing variable and whether a gateway key exists, never a value", () => {
    const diagnostic = failureDiagnostic({
      jobId: "job-1",
      reason: "model-not-configured",
      env: { AI_GATEWAY_API_KEY: "vck_super_secret" },
    });
    expect(diagnostic).toEqual({
      jobId: "job-1",
      reason: "model-not-configured",
      missingEnv: ["EXTRACTION_MODEL"],
      gatewayKeyPresent: true,
    });
    expect(JSON.stringify(diagnostic)).not.toContain("vck_super_secret");
  });

  it("tells a missing key from a rejected one on an auth failure", () => {
    const error = named("GatewayAuthenticationError", { statusCode: 401 });
    expect(failureDiagnostic({ jobId: "j", reason: "gateway-auth", error, env: {} }).gatewayKeyPresent).toBe(false);
    expect(
      failureDiagnostic({ jobId: "j", reason: "gateway-auth", error, env: { AI_GATEWAY_API_KEY: "x" } })
        .gatewayKeyPresent,
    ).toBe(true);
  });

  it("keeps the error name and status code but not its message", () => {
    const error = named("GatewayAuthenticationError", { statusCode: 401 });
    const diagnostic = failureDiagnostic({ jobId: "j", reason: "gateway-auth", error, env: {} });
    expect(diagnostic.errorName).toBe("GatewayAuthenticationError");
    expect(diagnostic.statusCode).toBe(401);
    expect(JSON.stringify(diagnostic)).not.toContain("sk-live-secret");
  });

  it("has a distinct log line per reason", () => {
    const lines = [
      "model-not-configured",
      "gateway-auth",
      "gateway-rate-limit",
      "model-not-found",
      "model-timeout",
      "bad-model-output",
      "model-error",
    ].map((reason) => failureLine(reason as Parameters<typeof failureLine>[0]));
    expect(new Set(lines).size).toBe(lines.length);
  });
});
