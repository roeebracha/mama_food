import { describe, expect, it } from "vitest";

import { greeting } from "./greeting";

describe("greeting", () => {
  it("follows the time of day", () => {
    expect(greeting(8)).toBe("בוקר טוב");
    expect(greeting(13)).toBe("צהריים טובים");
    expect(greeting(19)).toBe("ערב טוב");
    expect(greeting(23)).toBe("לילה טוב");
    expect(greeting(2)).toBe("לילה טוב");
  });

  it("switches exactly on the hour", () => {
    expect(greeting(4)).toBe("לילה טוב");
    expect(greeting(5)).toBe("בוקר טוב");
    expect(greeting(12)).toBe("צהריים טובים");
    expect(greeting(17)).toBe("ערב טוב");
    expect(greeting(22)).toBe("לילה טוב");
  });
});
