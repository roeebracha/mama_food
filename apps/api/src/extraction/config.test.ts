import { beforeEach, describe, expect, it } from "vitest";

import {
  extractionConfigProblems,
  reportExtractionConfig,
  reportExtractionConfigOnce,
  resetExtractionConfigReport,
} from "./config";

describe("extractionConfigProblems", () => {
  it("reports nothing when both variables are set", () => {
    expect(
      extractionConfigProblems({ EXTRACTION_MODEL: "google/gemini-3.5-flash", AI_GATEWAY_API_KEY: "k" }),
    ).toEqual([]);
  });

  it("names both variables when a local env has neither", () => {
    expect(extractionConfigProblems({}).map((problem) => problem.name)).toEqual([
      "EXTRACTION_MODEL",
      "AI_GATEWAY_API_KEY",
    ]);
  });

  it("treats an empty or blank value as missing", () => {
    expect(
      extractionConfigProblems({ EXTRACTION_MODEL: "  ", AI_GATEWAY_API_KEY: "" }).map((p) => p.name),
    ).toEqual(["EXTRACTION_MODEL", "AI_GATEWAY_API_KEY"]);
  });

  it("does not require the gateway key on Vercel, where OIDC is the fallback", () => {
    expect(
      extractionConfigProblems({ EXTRACTION_MODEL: "m", VERCEL: "1" }).map((problem) => problem.name),
    ).toEqual([]);
  });

  it("still requires the model id on Vercel", () => {
    expect(extractionConfigProblems({ VERCEL: "1" }).map((problem) => problem.name)).toEqual([
      "EXTRACTION_MODEL",
    ]);
  });
});

describe("reportExtractionConfig", () => {
  beforeEach(() => resetExtractionConfigReport());

  it("warns once per missing variable and never prints a value", () => {
    const lines: string[] = [];
    reportExtractionConfig({ AI_GATEWAY_API_KEY: "", EXTRACTION_MODEL: "" }, (m) => lines.push(m));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("EXTRACTION_MODEL is not set");
    expect(lines[1]).toContain("AI_GATEWAY_API_KEY is not set");
  });

  it("notes the OIDC fallback on Vercel without calling it a problem", () => {
    const lines: string[] = [];
    const problems = reportExtractionConfig({ EXTRACTION_MODEL: "m", VERCEL: "1" }, (m) => lines.push(m));
    expect(problems).toEqual([]);
    expect(lines).toEqual([expect.stringContaining("OIDC")]);
  });

  it("is silent when everything is set", () => {
    const lines: string[] = [];
    reportExtractionConfig({ EXTRACTION_MODEL: "m", AI_GATEWAY_API_KEY: "k" }, (m) => lines.push(m));
    expect(lines).toEqual([]);
  });

  it("reports once per process", () => {
    const original = console.warn;
    const seen: string[] = [];
    console.warn = (m: string) => void seen.push(m);
    try {
      reportExtractionConfigOnce({});
      reportExtractionConfigOnce({});
    } finally {
      console.warn = original;
    }
    expect(seen).toHaveLength(2);
  });
});
