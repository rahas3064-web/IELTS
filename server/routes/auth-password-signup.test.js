import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashPassword } from "../passwords.js";
import { freshPhone, createTestApp } from "../test-support/http-app.js";

const password = "initial password phrase";
const newPassword = "revised password phrase";
const post = (device, path, body, options = {}) => device.request("POST", `/api/auth/${path}`, { body, ...options });
const getMe = (device) => device.request("GET", "/api/me");
let t;
beforeAll(async () => { t = await createTestApp(); });
afterAll(() => t.close());
beforeEach(() => t.resetLimits());

async function complete(device, email, confirmation = password) {
  return post(device, "complete-registration", { email, password, confirmation });
}

describe("required credentials after OTP signup", () => {
  it("blocks onboarding, product APIs and legacy credentials until registration is completed", async () => {
    const device = t.client();
    const phone = freshPhone();
    await t.signUp(device, phone, { pending: true });
    const pending = await getMe(device);
    expect(pending.json.user.completionRequired).toBe(true);
    expect(pending.json.user.email).toBeNull();
    expect((await device.request("GET", "/api/frame")).json.error.details.reason).toBe("registration_required");
    expect((await device.request("PUT", "/api/onboarding", { body: { step: 1, examType: "academic" } })).status).toBe(403);
    expect((await device.request("PUT", "/api/account/email-password", { body: { password } })).status).toBe(403);
    expect((await complete(device, "new@example.test", newPassword)).status).toBe(400);
    expect((await complete(t.client(), "new@example.test")).status).toBe(401);
    expect((await post(device, "complete-registration", { email: "new@example.test", password, confirmation: password }, {
      origin: "https://other.example",
    })).status).toBe(403);

    expect((await complete(device, "  New@EXAMPLE.test  ")).status).toBe(200);
    expect((await getMe(device)).json.user).toMatchObject({ email: "new@example.test", hasPassword: true });
    expect((await getMe(device)).json.user.completionRequired).toBeUndefined();
    expect((await complete(device, "overwrite@example.test")).status).toBe(403);
    expect((await device.request("PUT", "/api/onboarding", { body: { step: 1, examType: "academic" } })).status).toBe(200);
    const { rows } = await t.db.query("select email_verified_at from users where phone = $1", [phone]);
    expect(rows[0].email_verified_at).toBeNull();
    expect((await post(t.client(), "password/login", { email: "NEW@example.test", password })).status).toBe(200);
  });

  it("keeps the completion gate intact after a duplicate email and across a new OTP session", async () => {
    const first = t.client();
    await t.signUp(first, freshPhone(), { pending: true });
    expect((await complete(first, "duplicate@example.test")).status).toBe(200);
    const second = t.client();
    const phone = freshPhone();
    await t.signUp(second, phone, { pending: true });
    expect((await complete(second, "Duplicate@EXAMPLE.test")).status).toBe(409);
    expect((await getMe(second)).json.user.completionRequired).toBe(true);
    const again = t.client();
    expect((await t.loginWithOtp(again, phone)).status).toBe(200);
    expect((await getMe(again)).json.user.completionRequired).toBe(true);
    expect((await complete(again, "other@example.test")).status).toBe(200);
  });
});

describe("password recovery", () => {
  it("accepts only a recovery code, enforces CSRF, revokes prior sessions and consumes its grant once", async () => {
    const device = t.client();
    const phone = freshPhone();
    await t.signUp(device, phone, { pending: true });
    const email = "recovery@example.test";
    expect((await complete(device, email)).status).toBe(200);
    const guest = t.client();
    const unknown = t.client();
    const issued = await post(guest, "otp/request", { phone, purpose: "recovery" });
    expect(issued.status).toBe(200);
    expect((await post(unknown, "otp/request", { phone: freshPhone(), purpose: "recovery" })).json).toEqual(issued.json);
    const code = t.lastCodeFor(phone);
    expect((await post(guest, "otp/verify", { phone, code, purpose: "login" })).status).toBe(400);
    const verified = await post(guest, "otp/verify", { phone, code, purpose: "recovery" });
    expect(verified.status).toBe(200);
    expect(Object.keys(verified.json)).toEqual(["recoveryToken"]);
    expect(verified.setCookies).toHaveLength(0);
    expect((await post(guest, "otp/verify", { phone, code, purpose: "recovery" })).status).toBe(400);
    const reset = { recoveryToken: verified.json.recoveryToken, password: newPassword, confirmation: newPassword };
    expect((await post(guest, "password/reset", reset, { origin: "https://other.example" })).status).toBe(403);
    expect((await post(guest, "password/reset", { ...reset, confirmation: password })).status).toBe(400);
    expect((await post(guest, "password/reset", reset)).status).toBe(200);
    expect((await getMe(guest)).status).toBe(401);
    expect((await getMe(device)).status).toBe(401);
    expect((await post(guest, "password/reset", reset)).status).toBe(400);
    expect((await post(guest, "password/login", { email, password })).status).toBe(401);
    expect((await post(guest, "password/login", { email, password: newPassword })).status).toBe(200);
  });

  it("rejects expired grants and cannot turn an unknown phone into an account", async () => {
    const device = t.client();
    const phone = freshPhone();
    await t.signUp(device, phone);
    const verified = await t.loginWithOtp(t.client(), phone, "recovery");
    expect(verified.status).toBe(200);
    t.clock.advance(601);
    expect((await post(t.client(), "password/reset", { recoveryToken: verified.json.recoveryToken, password, confirmation: password })).status).toBe(400);
    const unknown = freshPhone();
    const missing = await t.loginWithOtp(t.client(), unknown, "recovery");
    expect(missing.status).toBe(400);
    expect(missing.json.recoveryToken).toBeUndefined();
    expect((await t.db.query("select id from users where phone = $1", [unknown])).rows).toHaveLength(0);
  });
});

it("preserves existing password login while SMS is unavailable and cannot register without OTP", async () => {
  const off = await createTestApp({ testSmsDisabled: true });
  try {
    const phone = freshPhone();
    const email = "existing@example.test";
    await off.db.query(
      "insert into users (first_name, last_name, phone, email, password_hash) values ('Existing', 'Learner', $1, $2, $3)",
      [phone, email, await hashPassword(password)],
    );
    expect((await off.client().request("GET", "/api/auth/options")).json.smsOtp).toBe(false);
    for (const purpose of ["signup", "login", "recovery"]) {
      expect((await post(off.client(), "otp/request", { phone, purpose })).status).toBe(503);
    }
    expect(off.sent).toHaveLength(0);
    expect((await post(off.client(), "password/register", { phone, password })).status).toBe(404);
    expect((await post(off.client(), "password/login", { email, password, acceptedLegal: true })).status).toBe(200);
    expect((await off.db.query("select document from legal_acceptances")).rows).toEqual([{ document: "terms" }]);
  } finally {
    await off.close();
  }
});
