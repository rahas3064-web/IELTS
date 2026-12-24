// /api/auth/*: OTP request/verify, register, password login, logout (spec S1).
import { randomBytes } from "node:crypto";
import express from "express";
import { audit } from "../core/audit.js";
import { ApiError } from "../core/errors.js";
import { toLatinDigits } from "../core/phone.js";
import { parseBody, v } from "../core/validate.js";
import { enforceLimit } from "../auth/limits.js";
import { assertDevBypass } from "../auth/dev-bypass.js";
import { issueSignupToken, newSessionToken, readSignupToken, sha256Hex } from "../auth/tokens.js";
import { clientAddress } from "../rate-limit.js";
import { hashPassword, verifyPassword } from "../passwords.js";
import { fieldFailure, isUniqueViolation, requirePhone, wrap } from "./util.js";
import { toPublicUser } from "./me-payload.js";
import { registerLearner } from "./register.js";
import { LEGAL_VERSION } from "../../lib/legal-version.js";

const SIGNUP_TOKEN_TTL_MS = 10 * 60_000;
const RECOVERY_TTL_MS = 10 * 60_000;
const PASSWORD_LOGIN_EMAIL_LIMIT = { max: 5, windowSec: 900 };
const PASSWORD_LOGIN_IP_LIMIT = { max: 30, windowSec: 900 };
const DEV_BYPASS_IP_LIMIT = { max: 30, windowSec: 900 };
const USER_COLUMNS = `id, phone, first_name, last_name, email, role, locale, status, (password_hash is not null) as has_password, (phone_verified_at is not null) as phone_verified`;

const purposeField = v.optional(v.oneOf(["login", "signup", "recovery", "verify_phone", "credentials"]));
const legalField = v.optional(v.oneOf([true]));
const requestSchema = v.object({ phone: v.string({ min: 1, max: 40 }), purpose: purposeField });
const verifySchema = v.object({
  phone: v.string({ min: 1, max: 40 }),
  code: v.string({ pattern: /^\d{5}$/, transform: toLatinDigits }),
  purpose: purposeField,
  acceptedLegal: legalField,
});
const registerSchema = v.object({
  signupToken: v.string({ min: 1, max: 2048 }),
  firstName: v.string({ min: 1, max: 60 }),
  lastName: v.string({ min: 1, max: 60 }),
  referralCode: v.optional(v.string({ max: 64 })),
  locale: v.optional(v.oneOf(["fa", "en"])),
  acceptedLegal: v.oneOf([true]),
});
const passwordLoginSchema = v.object({
  email: v.optional(v.string({ min: 1, max: 254, transform: (s) => s.toLowerCase() })),
  phone: v.optional(v.string({ min: 1, max: 40 })),
  password: v.string({ min: 1, max: 128, trim: false }),
  acceptedLegal: legalField,
});
const newPassword = v.string({ min: 8, max: 128, trim: false });
const completionSchema = v.object({
  email: v.string({ min: 1, max: 254, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, transform: (s) => s.toLowerCase() }),
  password: newPassword,
  confirmation: newPassword,
});
const resetSchema = v.object({
  recoveryToken: v.string({ pattern: /^[\w-]{43}$/ }),
  password: newPassword,
  confirmation: newPassword,
});

const invalidGrant = () => new ApiError(400, "validation_failed", {
  fa: "مهلت این تأیید تمام شده است. دوباره کد بگیرید.",
  en: "This verification has expired. Request a new code.",
  details: { field: "signupToken" },
});
const invalidCode = () => new ApiError(400, "validation_failed", {
  fa: "کد تأیید درست نیست یا اعتبارش تمام شده است.",
  en: "The verification code is invalid or has expired.",
});

function assertPasswordsMatch({ password, confirmation }) {
  if (password !== confirmation) throw new ApiError(400, "validation_failed", {
    fa: "رمز عبور و تکرار آن یکسان نیستند.",
    en: "The passwords do not match.",
    details: { field: "confirmation" },
  });
}

// Verifying against a throw-away hash when the account is missing keeps the
// response time of "unknown email" close to "wrong password".
let dummyHashPromise = null;
const dummyHash = () => (dummyHashPromise ??= hashPassword(randomBytes(16).toString("hex")));

const genericLoginFailure = () =>
  new ApiError(401, "unauthenticated", {
    fa: "شماره، ایمیل یا رمز عبور درست نیست.",
    en: "The phone, email, or password is incorrect.",
  });

/** @param {ReturnType<import("../auth/context.js").createAuthContext>} ctx */
export function authRoutes(ctx) {
  const router = express.Router();
  const { db, secret, now } = ctx;
  const actorRoleOf = (row) => row.role;

  function requireSms() {
    if (!ctx.learnerSmsOtp) throw new ApiError(503, "sms_failed");
  }

  async function issueSignup(phone) {
    const at = now();
    const signupToken = issueSignupToken(secret, { phone, now: at, ttlMs: SIGNUP_TOKEN_TTL_MS });
    await db.transaction(async (tx) => {
      await tx.query("delete from auth_flow_grants where expires_at <= $1", [at]);
      await tx.query(
        "insert into auth_flow_grants (token_hash, purpose, phone, expires_at) values ($1, 'signup', $2, $3) on conflict do nothing",
        [sha256Hex(signupToken), phone, new Date(at.getTime() + SIGNUP_TOKEN_TTL_MS)],
      );
    });
    return { needsProfile: true, signupToken };
  }

  async function requireOwnPhone(req, phone) {
    const { user } = await ctx.sessions.authenticate(req.headers.cookie);
    if (user.phone !== phone) throw new ApiError(403, "forbidden");
    return user;
  }

  /** Start a session for an existing, non-blocked user and audit the login. */
  async function logIn(req, res, row, method, acceptedLegal = false) {
    if (row.status === "blocked") throw new ApiError(403, "blocked");
    const session = {
      userId: row.id,
      userAgent: req.get("user-agent"),
      ip: clientAddress(req),
      actorRole: actorRoleOf(row),
    };
    const started = await db.transaction(async (tx) => {
      // Share the user lock with recovery so a request that checked the old
      // password cannot mint a fresh session after the password was reset.
      const { rows } = await tx.query(
        "select status, password_hash, phone, phone_verified_at from users where id = $1 for update",
        [row.id],
      );
      const latest = rows[0];
      if (latest?.status === "blocked") throw new ApiError(403, "blocked");
      if (latest?.status !== "active") throw genericLoginFailure();
      if (method === "password" && latest.password_hash !== row.password_hash) throw genericLoginFailure();
      if (method === "otp" && (latest.phone !== row.phone || !latest.phone_verified_at)) throw invalidCode();
      if (acceptedLegal) {
        await tx.query(
          "insert into legal_acceptances (user_id, document, version, accepted_at) values ($1, 'terms', $2, $3) on conflict do nothing",
          [row.id, LEGAL_VERSION, now()],
        );
      }
      return ctx.sessions.startIn(tx, { ...session, kind: "learner" });
    });
    ctx.startSessionCookie(res, started);
    await audit(db, {
      actorId: row.id,
      actorRole: actorRoleOf(row),
      action: method === "password" ? "auth_password_login" : "auth_login",
      targetType: "user",
      targetId: row.id,
      ipHash: ctx.ipHash(req),
      meta: { method, phone: row.phone },
    });
    return toPublicUser(row);
  }

  router.post(
    "/otp/request",
    ctx.originGuard,
    wrap(async (req, res) => {
      requireSms();
      const { phone: rawPhone, purpose = "login" } = parseBody(requestSchema, req.body);
      const phone = requirePhone(rawPhone);
      if (purpose === "verify_phone" || purpose === "credentials") await requireOwnPhone(req, phone);
      const result = await ctx.otp.request({ phone, purpose, ip: clientAddress(req) });
      res.json({ ok: true, ...result });
    }),
  );

  router.post(
    "/otp/verify",
    ctx.originGuard,
    wrap(async (req, res) => {
      requireSms();
      const body = parseBody(verifySchema, req.body);
      const phone = requirePhone(body.phone);
      const purpose = body.purpose ?? "login";
      if (purpose === "credentials") throw new ApiError(400, "validation_failed");
      const owner = purpose === "verify_phone" ? await requireOwnPhone(req, phone) : null;
      await ctx.otp.verify({ phone, purpose, code: body.code });
      if (owner) {
        await db.query("update users set phone_verified_at = $3 where id = $1 and phone = $2 and phone_verified_at is null", [owner.id, phone, now()]);
        res.json({ ok: true });
        return;
      }
      if (purpose === "signup") {
        res.json(await issueSignup(phone));
        return;
      }
      if (purpose === "recovery") {
        const recoveryToken = newSessionToken();
        await db.transaction(async (tx) => {
          const { rows } = await tx.query(
            "select id from users where phone = $1 and phone_verified_at is not null and status = 'active' and role = 'learner' for update",
            [phone],
          );
          if (!rows[0]) throw invalidCode();
          const at = now();
          await tx.query("delete from auth_flow_grants where expires_at <= $1 or (user_id = $2 and purpose = 'recovery')", [at, rows[0].id]);
          await tx.query(
            "insert into auth_flow_grants (token_hash, purpose, phone, user_id, expires_at) values ($1, 'recovery', $2, $3, $4)",
            [sha256Hex(recoveryToken), phone, rows[0].id, new Date(at.getTime() + RECOVERY_TTL_MS)],
          );
        });
        res.set("Cache-Control", "no-store").json({ recoveryToken });
        return;
      }
      const { rows } = await db.query(`select ${USER_COLUMNS} from users where phone = $1 and phone_verified_at is not null and status in ('active', 'blocked') and role = 'learner'`, [phone]);
      if (!rows[0]) throw invalidCode();
      res.json({ user: await logIn(req, res, rows[0], "otp", body.acceptedLegal) });
    }),
  );

  // Local-only (AUTH_DEV_BYPASS=true): the UI asks whether to skip the SMS code step.
  router.get("/dev-bypass", (_req, res) => {
    res.json({ enabled: ctx.devBypass });
  });

  router.get("/options", (_req, res) => {
    res.json({ smsOtp: ctx.learnerSmsOtp });
  });

  // Local-only: the same as /otp/verify without the SMS code. 404 when the switch is off.
  router.post(
    "/dev-bypass/phone",
    ctx.originGuard,
    wrap(async (req, res) => {
      assertDevBypass(ctx);
      const { phone } = parseBody(requestSchema, req.body);
      const normalised = requirePhone(phone);
      await enforceLimit(db, `devbypass:ip:${sha256Hex(clientAddress(req)).slice(0, 32)}`, DEV_BYPASS_IP_LIMIT.max, DEV_BYPASS_IP_LIMIT.windowSec);
      const { rows } = await db.query(`select ${USER_COLUMNS} from users where phone = $1`, [normalised]);
      res.json(rows[0] ? { user: await logIn(req, res, rows[0], "dev_bypass") } : await issueSignup(normalised));
    }),
  );

  router.post(
    "/register",
    ctx.originGuard,
    wrap(async (req, res) => {
      const body = parseBody(registerSchema, req.body);
      const claim = readSignupToken(secret, body.signupToken, { now: now() });
      if (!claim) throw invalidGrant();
      let created;
      try {
        created = await registerLearner(ctx, req, {
          phone: claim.phone,
          ...body,
          async consumeGrant(tx) {
            const { rows } = await tx.query(
              "delete from auth_flow_grants where token_hash = $1 and purpose = 'signup' and phone = $2 and expires_at > $3 returning token_hash",
              [sha256Hex(body.signupToken), claim.phone, now()],
            );
            if (!rows[0]) throw invalidGrant();
          },
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ApiError(409, "conflict", {
            fa: "با این شماره قبلاً ثبت‌نام شده. وارد شو.",
            en: "This phone number is already registered. Sign in instead.",
          });
        }
        throw error;
      }
      ctx.startSessionCookie(res, created.started);
      res.status(201).json({ user: created.user, referral: created.referral });
    }),
  );

  router.post(
    "/complete-registration",
    ctx.originGuard,
    ctx.requireUser({ allowIncomplete: true }),
    wrap(async (req, res) => {
      const body = parseBody(completionSchema, req.body);
      assertPasswordsMatch(body);
      await enforceLimit(db, `complete:user:${req.user.id}`, 10, 900);
      const passwordHash = await hashPassword(body.password);
      try {
        const started = await db.transaction(async (tx) => {
          const { rows: owners } = await tx.query("select id from users where id = $1 and status = 'active' for update", [req.user.id]);
          if (!owners[0]) throw new ApiError(403, "forbidden");
          const { rows: sessions } = await tx.query(
            "select id from sessions where id = $1 and user_id = $2 and revoked_at is null and expires_at > $3",
            [req.session.id, req.user.id, now()],
          );
          if (!sessions[0]) throw new ApiError(401, "unauthenticated");
          const { rows } = await tx.query("delete from pending_account_completions where user_id = $1 returning user_id", [req.user.id]);
          if (!rows[0]) throw new ApiError(403, "forbidden");
          await tx.query("update users set email = $2, password_hash = $3 where id = $1", [req.user.id, body.email, passwordHash]);
          return ctx.sessions.startIn(tx, {
            userId: req.user.id, kind: "learner", userAgent: req.get("user-agent"),
            ip: clientAddress(req), actorRole: req.user.role,
          });
        });
        ctx.startSessionCookie(res, started);
      } catch (error) {
        if (isUniqueViolation(error, "users_email_lower_key")) {
          throw new ApiError(409, "conflict", {
            fa: "این ایمیل قبلاً برای حساب دیگری ثبت شده است.",
            en: "This email is already in use.",
            details: { field: "email" },
          });
        }
        throw error;
      }
      res.json({ ok: true });
    }),
  );

  router.post(
    "/password/reset",
    ctx.originGuard,
    wrap(async (req, res) => {
      const body = parseBody(resetSchema, req.body);
      assertPasswordsMatch(body);
      await enforceLimit(db, `reset:ip:${sha256Hex(clientAddress(req)).slice(0, 32)}`, PASSWORD_LOGIN_IP_LIMIT.max, PASSWORD_LOGIN_IP_LIMIT.windowSec);
      const tokenHash = sha256Hex(body.recoveryToken);
      const { rows } = await db.query("select user_id from auth_flow_grants where token_hash = $1 and purpose = 'recovery' and expires_at > $2", [tokenHash, now()]);
      if (!rows[0]) throw invalidCode();
      const userId = rows[0].user_id;
      const passwordHash = await hashPassword(body.password);
      await db.transaction(async (tx) => {
        const { rows: users } = await tx.query("select phone, role, status, phone_verified_at from users where id = $1 for update", [userId]);
        const user = users[0];
        if (!user || user.status !== "active" || !user.phone_verified_at || user.role !== "learner") throw invalidCode();
        const { rows: grants } = await tx.query(
          "delete from auth_flow_grants where token_hash = $1 and purpose = 'recovery' and user_id = $2 and phone = $3 and expires_at > $4 returning user_id",
          [tokenHash, userId, user.phone, now()],
        );
        if (!grants[0]) throw invalidCode();
        await tx.query("update users set password_hash = $2 where id = $1", [userId, passwordHash]);
        await ctx.sessions.revokeAll(tx, userId, "logout");
        await audit(tx, {
          actorId: userId, actorRole: user.role, action: "auth_password_reset",
          targetType: "user", targetId: userId, ipHash: ctx.ipHash(req),
        });
      });
      ctx.clearSessionCookie(res);
      res.json({ ok: true });
    }),
  );

  router.post(
    "/password/login",
    ctx.originGuard,
    wrap(async (req, res) => {
      const body = parseBody(passwordLoginSchema, req.body);
      const hasEmail = body.email !== undefined;
      const hasPhone = body.phone !== undefined;
      if (hasEmail === hasPhone) throw fieldFailure(hasEmail ? "email" : "phone", "invalid_value");
      const email = hasEmail ? body.email : null;
      const phone = hasPhone ? requirePhone(body.phone) : null;
      if (email !== null && !email.includes("@")) throw fieldFailure("email", "invalid_format");
      const identifier = email ?? phone;
      const bucket = email !== null ? "email" : "phone";
      await enforceLimit(db, `pwlogin:ip:${sha256Hex(clientAddress(req)).slice(0, 32)}`, PASSWORD_LOGIN_IP_LIMIT.max, PASSWORD_LOGIN_IP_LIMIT.windowSec);
      await enforceLimit(db, `pwlogin:${bucket}:${sha256Hex(identifier).slice(0, 32)}`, PASSWORD_LOGIN_EMAIL_LIMIT.max, PASSWORD_LOGIN_EMAIL_LIMIT.windowSec);
      const { rows } = await db.query(
        `select ${USER_COLUMNS}, password_hash from users where ${email !== null ? "lower(email) = $1" : "phone = $1"}`,
        [identifier],
      );
      const row = rows[0];
      const matches = await verifyPassword(body.password, row?.password_hash ?? (await dummyHash()));
      // Unknown account, wrong password, and a phone-only account all look the same.
      // A saved email can sign in immediately. Phone + password is the same check.
      if (!row?.password_hash || !matches) throw genericLoginFailure();
      res.json({ user: await logIn(req, res, row, "password", body.acceptedLegal) });
    }),
  );

  router.post(
    "/logout",
    ctx.originGuard,
    wrap(async (req, res) => {
      const revoked = await ctx.sessions.revokeFromCookie(req.headers.cookie, "logout");
      if (revoked) {
        const { rows } = await db.query("select role from users where id = $1", [revoked.userId]);
        await audit(db, {
          actorId: revoked.userId,
          actorRole: rows[0]?.role ?? "learner",
          action: "auth_logout",
          targetType: "session",
          targetId: revoked.sessionId,
          ipHash: ctx.ipHash(req),
        });
      }
      ctx.clearSessionCookie(res);
      res.json({ ok: true });
    }),
  );

  return router;
}
