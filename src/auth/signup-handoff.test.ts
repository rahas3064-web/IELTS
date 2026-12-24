import { describe, expect, it } from "vitest";
import { readSignupHandoff } from "./signup-handoff";

describe("readSignupHandoff", () => {
  it("reads a signup token and phone from router state", () => {
    expect(readSignupHandoff({ signupToken: "signed.token", phone: "09120000000" })).toEqual({
      signupToken: "signed.token",
      phone: "09120000000",
    });
  });

  it("rejects missing, oversized, or non-object state", () => {
    expect(readSignupHandoff(null)).toBeNull();
    expect(readSignupHandoff(undefined)).toBeNull();
    expect(readSignupHandoff("signed.token")).toBeNull();
    expect(readSignupHandoff({ signupToken: "signed.token" })).toBeNull();
    expect(readSignupHandoff({ phone: "09120000000" })).toBeNull();
    expect(readSignupHandoff({ signupToken: "", phone: "09120000000" })).toBeNull();
    expect(readSignupHandoff({ signupToken: "x".repeat(2049), phone: "09120000000" })).toBeNull();
  });
});
