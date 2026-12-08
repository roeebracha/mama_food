import { describe, expect, it, vi } from "vitest";

import {
  APPLE_SIGN_IN_FAILURE_MESSAGE,
  DEV_SIGN_IN_FAILURE_MESSAGE,
  GOOGLE_SIGN_IN_FAILURE_MESSAGE,
  missingSignInConfigMessage,
  reportSignInFailure,
  SESSION_EXPIRED_MESSAGE,
  clearSignedOutReason,
  markSessionExpired,
  peekSignedOutReason,
} from "./sign-in-failure";

describe("sign-in failure", () => {
  it("shows one Hebrew sentence and stays quiet when the cook cancels", () => {
    const warn = vi.fn();
    expect(reportSignInFailure(new Error("nonce-missing"), "google", warn)).toBe(
      GOOGLE_SIGN_IN_FAILURE_MESSAGE,
    );
    expect(reportSignInFailure(new Error("nonce-mismatch"), "google", warn)).toBe(
      GOOGLE_SIGN_IN_FAILURE_MESSAGE,
    );
    expect(reportSignInFailure(new Error("google-sign-in-cancelled"), "google", warn)).toBeNull();
    expect(reportSignInFailure(new Error("apple-sign-in-cancelled"), "apple", warn)).toBeNull();
    expect(reportSignInFailure(new Error("apple-sign-in-failed"), "apple", warn)).toBe(
      APPLE_SIGN_IN_FAILURE_MESSAGE,
    );
    expect(reportSignInFailure(new Error("dev-login-disabled"), "dev", warn)).toBe(
      DEV_SIGN_IN_FAILURE_MESSAGE,
    );
    expect(warn).toHaveBeenNthCalledWith(1, "sign-in failed: nonce-missing");
    expect(warn).toHaveBeenNthCalledWith(2, "sign-in failed: nonce-mismatch");
    expect(warn).toHaveBeenNthCalledWith(3, "sign-in failed: apple-sign-in-failed");
    expect(warn).toHaveBeenNthCalledWith(4, "sign-in failed: dev-login-disabled");
  });

  it("does not log a token or a raw nonce", () => {
    const warn = vi.fn();
    const token = "eyJhbGciOiJIUzI1NiJ9.payload.sig";
    const rawNonce = "ab+c/d==";
    reportSignInFailure(new Error(`${token} ${rawNonce}`), "google", warn);
    expect(warn).toHaveBeenCalledWith("sign-in failed: unknown");
    const line = String(warn.mock.calls[0]?.[0]);
    expect(line).not.toContain(token);
    expect(line).not.toContain(rawNonce);
  });

  it("names the missing public values in Hebrew", () => {
    expect(
      missingSignInConfigMessage({ supabase: false, google: false, platform: "ios" }),
    ).toBe("חסרים משתני סביבה: כתובת Supabase, מפתח anon, מזהה הלקוח של גוגל ל-iOS.");
    expect(missingSignInConfigMessage({ supabase: true, google: false, platform: "android" })).toBe(
      "חסרים משתני סביבה: מזהה הלקוח של גוגל ל-Android.",
    );
  });

  it("remembers an expired session only until the sign-in screen reads it", () => {
    expect(SESSION_EXPIRED_MESSAGE).toContain("פג תוקף");
    markSessionExpired();
    expect(peekSignedOutReason()).toBe("expired");
    clearSignedOutReason();
    expect(peekSignedOutReason()).toBeNull();
  });
});
