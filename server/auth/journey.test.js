import { describe, expect, it } from "vitest";
import { journeyAllows, journeyNext, journeyStage } from "./journey.js";

describe("journeyStage", () => {
  it("keeps a new account on onboarding even when a password already exists", () => {
    expect(journeyStage({ onboardingCompleted: false, hasPassword: true })).toBe("onboarding");
    expect(journeyStage({ onboardingCompleted: false, hasPassword: false })).toBe("onboarding");
  });

  it("asks for a password only after onboarding", () => {
    expect(journeyStage({ onboardingCompleted: true, hasPassword: false })).toBe("password");
  });

  it("opens the product once both are done", () => {
    expect(journeyStage({ onboardingCompleted: true, hasPassword: true })).toBe("ready");
  });
});

describe("journeyNext", () => {
  it("orders onboarding, password, placement, then the dashboard", () => {
    expect(journeyNext({ onboardingCompleted: false, hasPassword: false, placementCompleted: false })).toBe("onboarding");
    expect(journeyNext({ onboardingCompleted: true, hasPassword: false, placementCompleted: false })).toBe("password");
    expect(journeyNext({ onboardingCompleted: true, hasPassword: true, placementCompleted: false })).toBe("placement");
    expect(journeyNext({ onboardingCompleted: true, hasPassword: true, placementCompleted: true })).toBe("dashboard");
  });
});

describe("journeyAllows", () => {
  it("lets an unfinished account finish onboarding and nothing else", () => {
    expect(journeyAllows("onboarding", "PUT", "/api/onboarding")).toBe(true);
    expect(journeyAllows("onboarding", "GET", "/api/me")).toBe(true);
    expect(journeyAllows("onboarding", "PUT", "/api/me/locale")).toBe(true);
    expect(journeyAllows("onboarding", "POST", "/api/account/delete")).toBe(true);
    expect(journeyAllows("onboarding", "POST", "/api/auth/logout")).toBe(true);
    expect(journeyAllows("onboarding", "GET", "/api/practice/sets")).toBe(false);
    expect(journeyAllows("onboarding", "PUT", "/api/account/email-password")).toBe(false);
    expect(journeyAllows("onboarding", "GET", "/api/frame")).toBe(false);
    expect(journeyAllows("onboarding", "POST", "/api/placement/start")).toBe(false);
  });

  it("lets a finished account without a password only set one", () => {
    expect(journeyAllows("password", "GET", "/api/me")).toBe(true);
    expect(journeyAllows("password", "PUT", "/api/account/email-password")).toBe(true);
    expect(journeyAllows("password", "POST", "/api/auth/otp/request")).toBe(true);
    expect(journeyAllows("password", "POST", "/api/account/delete")).toBe(true);
    expect(journeyAllows("password", "GET", "/api/practice/sets")).toBe(false);
    expect(journeyAllows("password", "POST", "/api/placement/attempts")).toBe(false);
    expect(journeyAllows("password", "GET", "/api/frame")).toBe(false);
    expect(journeyAllows("password", "PUT", "/api/onboarding")).toBe(false);
  });

  it("leaves admin and health routes alone", () => {
    expect(journeyAllows("onboarding", "POST", "/api/admin/auth/login")).toBe(true);
    expect(journeyAllows("password", "GET", "/api/health")).toBe(true);
  });

  it("allows every learner route once the account is ready", () => {
    expect(journeyAllows("ready", "GET", "/api/practice/sets")).toBe(true);
    expect(journeyAllows("ready", "GET", "/api/frame")).toBe(true);
  });
});
