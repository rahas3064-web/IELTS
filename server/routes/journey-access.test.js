import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { freshPhone, createTestApp } from "../test-support/http-app.js";

let t;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.resetLimits());

async function onboard(device) {
  expect((await device.request("PUT", "/api/onboarding", { body: { step: 1, examType: "academic" } })).status).toBe(200);
  expect((await device.request("PUT", "/api/onboarding", { body: { step: 2, targetBand: 6.5, examDatePrecision: "unknown" } })).status).toBe(200);
  expect((await device.request("PUT", "/api/onboarding", { body: { step: 3, placementMode: "quick" } })).status).toBe(200);
}

describe("learner entry gate", () => {
  it("keeps a new account on onboarding endpoints", async () => {
    const phone = freshPhone();
    const device = t.client();
    const created = await t.signUp(device, phone);
    expect(created.status).toBe(201);
    const me = await device.request("GET", "/api/me");
    expect(me.json.access).toEqual({
      onboardingCompleted: false, hasPassword: false, placementCompleted: false, next: "onboarding",
    });
    for (const [method, path] of [["GET", "/api/practice/sets"], ["GET", "/api/frame"], ["GET", "/api/placement"], ["PUT", "/api/account/email-password"]]) {
      const res = await device.request(method, path, method === "PUT" ? { body: { password: "long enough 1" } } : {});
      expect(res.status, path).toBe(403);
      expect(res.json.error.details.reason).toBe("onboarding_required");
    }
    expect((await device.request("POST", "/api/auth/logout")).status).toBe(200);
  });

  it("requires a password after onboarding and then opens placement", async () => {
    const phone = freshPhone();
    const device = t.client();
    await t.signUp(device, phone);
    await onboard(device);
    const waiting = await device.request("GET", "/api/me");
    expect(waiting.json.access.next).toBe("password");
    expect(waiting.json.user.hasPassword).toBe(false);

    const practice = await device.request("GET", "/api/practice/sets");
    expect(practice.status).toBe(403);
    expect(practice.json.error.details.reason).toBe("password_required");
    expect((await device.request("GET", "/api/frame")).json.error.details.reason).toBe("password_required");

    const saved = await device.request("PUT", "/api/account/email-password", { body: { password: "long enough 1" } });
    expect(saved.status).toBe(200);
    expect(saved.json.user.hasPassword).toBe(true);
    const ready = await device.request("GET", "/api/me");
    expect(ready.json.access).toMatchObject({ onboardingCompleted: true, hasPassword: true, next: "placement" });
    expect((await device.request("GET", "/api/practice/sets")).status).toBe(200);
    expect((await device.request("GET", "/api/placement")).status).not.toBe(403);
  });

  it("does not replace an existing password from the recent OTP window", async () => {
    const device = t.client();
    await t.signUp(device, freshPhone());
    await onboard(device);
    expect((await device.request("PUT", "/api/account/email-password", { body: { password: "first password 1" } })).status).toBe(200);
    const replaced = await device.request("PUT", "/api/account/email-password", { body: { password: "second password 2" } });
    expect(replaced.status).toBe(403);
    expect(replaced.json.error.details.reason).toBe("reauth_required");
  });

  it("uses one OTP for a new number: the signup token registers without a second code", async () => {
    const phone = freshPhone();
    const device = t.client();
    t.clock.advance(61);
    expect((await device.request("POST", "/api/auth/otp/request", { body: { phone } })).status).toBe(200);
    const sent = t.sent.filter((row) => row.phone === phone).length;
    const verified = await device.request("POST", "/api/auth/otp/verify", { body: { phone, code: t.lastCodeFor(phone) } });
    expect(verified.json.needsProfile).toBe(true);
    expect(typeof verified.json.signupToken).toBe("string");
    const created = await device.request("POST", "/api/auth/register", {
      body: { signupToken: verified.json.signupToken, firstName: "Sara", lastName: "Ahmadi", acceptedLegal: true },
    });
    expect(created.status).toBe(201);
    expect(t.sent.filter((row) => row.phone === phone).length).toBe(sent);
    expect((await device.request("GET", "/api/me")).json.user.phoneVerified).toBe(true);
  });

  it("accepts email and password as soon as the email is saved, and still accepts the phone", async () => {
    const phone = freshPhone();
    const device = t.client();
    const created = await t.signUp(device, phone);
    await onboard(device);
    const email = "ready-now@example.com";
    expect((await device.request("PUT", "/api/account/email-password", { body: { email, password: "long enough 1" } })).status).toBe(200);
    const wrong = await t.client().request("POST", "/api/auth/password/login", { body: { email, password: "wrong password 1" } });
    expect(wrong.status).toBe(401);
    const allowed = await t.client().request("POST", "/api/auth/password/login", { body: { email: email.toUpperCase(), password: "long enough 1" } });
    expect(allowed.status).toBe(200);
    expect(allowed.json.user.id).toBe(created.json.user.id);
    expect((await t.client().request("POST", "/api/auth/password/login", { body: { phone, password: "long enough 1" } })).status).toBe(200);
  });

  it("lets an SMS-off signup with a password through after onboarding", async () => {
    const phone = freshPhone();
    const device = t.client();
    const created = await device.request("POST", "/api/auth/password/register", {
      body: { fullName: "Sara Ahmadi", phone, password: "long enough 1", acceptedLegal: true },
    });
    expect(created.status).toBe(201);
    expect(created.json.user.hasPassword).toBe(true);
    expect((await device.request("GET", "/api/practice/sets")).json.error.details.reason).toBe("onboarding_required");
    await onboard(device);
    const me = await device.request("GET", "/api/me");
    expect(me.json.access.next).toBe("placement");
    expect((await device.request("GET", "/api/practice/sets")).status).toBe(200);
    const login = await t.client().request("POST", "/api/auth/password/login", { body: { phone, password: "long enough 1" } });
    expect(login.status).toBe(200);
  });

  it("leaves an account that already finished both steps on the product", async () => {
    const device = t.client();
    const created = await t.signUp(device, freshPhone());
    await t.markReady(created.json.user.id);
    const me = await device.request("GET", "/api/me");
    expect(me.json.access.next).toBe("placement");
    expect((await device.request("GET", "/api/frame")).status).toBe(200);
    expect((await device.request("GET", "/api/practice/sets")).status).toBe(200);
  });
});
