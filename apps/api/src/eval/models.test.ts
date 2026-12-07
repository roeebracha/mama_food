import { describe, expect, it } from "vitest";

import { EVAL_DEFAULT_MODELS, evalModelList, modelIdForOneShot } from "./models";
import { photoPathFromArgv, redactSecrets } from "./photo-file";

describe("eval model list", () => {
  it("uses the default trio when the env value is empty", () => {
    expect(evalModelList(undefined)).toEqual([...EVAL_DEFAULT_MODELS]);
    expect(evalModelList("")).toEqual([...EVAL_DEFAULT_MODELS]);
    expect(evalModelList("  ,  ")).toEqual([...EVAL_DEFAULT_MODELS]);
  });

  it("uses the configured list when it has a model", () => {
    expect(evalModelList("google/gemini-3.5-flash, openai/gpt-4.1")).toEqual([
      "google/gemini-3.5-flash",
      "openai/gpt-4.1",
    ]);
  });
});

describe("extract one model id", () => {
  it("uses EXTRACTION_MODEL when it is set", () => {
    expect(modelIdForOneShot({ EXTRACTION_MODEL: "openai/gpt-4.1" })).toBe("openai/gpt-4.1");
  });

  it("uses the first eval default when EXTRACTION_MODEL is empty", () => {
    expect(modelIdForOneShot({})).toBe(EVAL_DEFAULT_MODELS[0]);
    expect(modelIdForOneShot({ EXTRACTION_MODEL: "  " })).toBe(EVAL_DEFAULT_MODELS[0]);
  });
});

describe("extract one arguments", () => {
  it("reads the photo path and skips flags", () => {
    expect(photoPathFromArgv(["node", "extract-one.ts", "--", "note.jpg"])).toBe("note.jpg");
    expect(photoPathFromArgv(["node", "extract-one.ts", "note.jpg"])).toBe("note.jpg");
    expect(photoPathFromArgv(["node", "extract-one.ts"])).toBeNull();
  });

  it("redacts the gateway key from an error string", () => {
    expect(redactSecrets("rejected key sk-test-value", "sk-test-value")).toBe("rejected key [redacted]");
    expect(redactSecrets("plain failure", "")).toBe("plain failure");
  });
});
