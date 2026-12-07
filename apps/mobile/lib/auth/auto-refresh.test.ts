import { describe, expect, it, vi } from "vitest";

import { bindAuthAutoRefresh } from "./auto-refresh";

describe("bindAuthAutoRefresh", () => {
  it("starts on mount, stops in the background, and starts again when active", () => {
    let listener: (state: string) => void = () => undefined;
    const remove = vi.fn();
    const auth = { startAutoRefresh: vi.fn(), stopAutoRefresh: vi.fn() };
    const stop = bindAuthAutoRefresh(
      {
        addEventListener: (_type, next) => {
          listener = next;
          return { remove };
        },
      },
      auth,
    );
    expect(auth.startAutoRefresh).toHaveBeenCalledOnce();
    listener("background");
    expect(auth.stopAutoRefresh).toHaveBeenCalledOnce();
    listener("active");
    expect(auth.startAutoRefresh).toHaveBeenCalledTimes(2);
    stop();
    expect(remove).toHaveBeenCalledOnce();
    expect(auth.stopAutoRefresh).toHaveBeenCalledTimes(2);
  });
});
