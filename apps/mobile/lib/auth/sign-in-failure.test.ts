import { describe, expect, it, vi } from "vitest";

import { reportSignInFailure, SIGN_IN_FAILURE_MESSAGE } from "./sign-in-failure";

describe("sign-in failure", () => {
  it("shows the same Hebrew sentence for a missing nonce and any other failure", () => {
    const warn = vi.fn();
    expect(reportSignInFailure(new Error("nonce-missing"), warn)).toBe(SIGN_IN_FAILURE_MESSAGE);
    expect(reportSignInFailure(new Error("sign-in-failed"), warn)).toBe(SIGN_IN_FAILURE_MESSAGE);
    expect(warn).toHaveBeenNthCalledWith(1, "sign-in failed: nonce-missing");
    expect(warn).toHaveBeenNthCalledWith(2, "sign-in failed: sign-in-failed");
  });

  it("does not log a token or a raw nonce", () => {
    const warn = vi.fn();
    const token = "eyJhbGciOiJIUzI1NiJ9.payload.sig";
    const rawNonce = "ab+c/d==";
    reportSignInFailure(new Error(`${token} ${rawNonce}`), warn);
    expect(warn).toHaveBeenCalledWith("sign-in failed: unknown");
    const line = String(warn.mock.calls[0]?.[0]);
    expect(line).not.toContain(token);
    expect(line).not.toContain(rawNonce);
  });
});
