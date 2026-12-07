import { describe, expect, it } from "vitest";

import { DEFAULT_EVAL_MODELS, evalModelList } from "./models";

describe("evalModelList", () => {
  it("uses the default trio when the env value is missing or blank", () => {
    expect(evalModelList(undefined)).toEqual(DEFAULT_EVAL_MODELS);
    expect(evalModelList("")).toEqual(DEFAULT_EVAL_MODELS);
    expect(evalModelList("  ,  ")).toEqual(DEFAULT_EVAL_MODELS);
  });

  it("uses the configured list when it has a model", () => {
    expect(evalModelList("google/gemini-3.5-flash, openai/gpt-4.1")).toEqual([
      "google/gemini-3.5-flash",
      "openai/gpt-4.1",
    ]);
  });
});
