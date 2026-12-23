// Learner entry stages. The cookie session is not enough: onboarding, then a
// password, then the rest of the product. Admin routes never come through here.
import { ApiError } from "../core/errors.js";
import { SESSION_COOKIE, parseCookies } from "./cookies.js";

/** @param {{onboardingCompleted: boolean, hasPassword: boolean}} input */
export function journeyStage({ onboardingCompleted, hasPassword }) {
  if (!onboardingCompleted) return "onboarding";
  if (!hasPassword) return "password";
  return "ready";
}

/**
 * What the client should open next. Placement is a hint for the UI.
 * The dashboard API stays open once onboarding and a password exist, so
 * accounts that already use the app are not sent back to placement.
 * @param {{onboardingCompleted: boolean, hasPassword: boolean, placementCompleted: boolean}} input
 */
export function journeyNext({ onboardingCompleted, hasPassword, placementCompleted }) {
  if (!onboardingCompleted) return "onboarding";
  if (!hasPassword) return "password";
  if (!placementCompleted) return "placement";
  return "dashboard";
}

const ONBOARDING_ROUTES = new Set([
  "GET /api/me",
  "PUT /api/me/locale",
  "PUT /api/onboarding",
  "POST /api/account/delete",
]);

const PASSWORD_ROUTES = new Set([
  "GET /api/me",
  "PUT /api/me/locale",
  "PUT /api/account/email-password",
  "POST /api/account/delete",
]);

/**
 * @param {"onboarding"|"password"|"ready"} stage
 * @param {string} method
 * @param {string} path
 */
export function journeyAllows(stage, method, path) {
  if (stage === "ready") return true;
  if (path === "/api/health" || path.startsWith("/api/auth/") || path.startsWith("/api/admin")) return true;
  const key = `${method.toUpperCase()} ${path}`;
  if (stage === "onboarding") return ONBOARDING_ROUTES.has(key);
  if (stage === "password") return PASSWORD_ROUTES.has(key);
  return false;
}

const blocked = (stage) => new ApiError(403, "forbidden", {
  fa: stage === "onboarding" ? "اول معرفی کوتاه رو تموم کن." : "اول یک رمز عبور بساز.",
  en: stage === "onboarding"
    ? "Finish onboarding before using the rest of the app."
    : "Create a password before continuing.",
  details: { reason: stage === "onboarding" ? "onboarding_required" : "password_required" },
});

/** Reject product APIs until the learner's stage allows them. Missing or invalid sessions pass through. */
export function createJourneyGuard(ctx) {
  return async function journeyGuard(req, _res, next) {
    const path = req.path || "";
    if (!path.startsWith("/api/") || path.startsWith("/api/auth") || path.startsWith("/api/admin") || path === "/api/health") {
      next();
      return;
    }
    if (!parseCookies(req.headers.cookie)[SESSION_COOKIE]) {
      next();
      return;
    }
    let auth;
    try {
      auth = await ctx.sessions.authenticate(req.headers.cookie, { kind: "learner" });
    } catch {
      next();
      return;
    }
    const { rows } = await ctx.db.query(
      `select (u.password_hash is not null) as has_password,
              (p.onboarding_completed_at is not null) as onboarded
       from users u
       left join learner_profiles p on p.user_id = u.id
       where u.id = $1`,
      [auth.user.id],
    );
    const stage = journeyStage({
      onboardingCompleted: Boolean(rows[0]?.onboarded),
      hasPassword: Boolean(rows[0]?.has_password),
    });
    if (journeyAllows(stage, req.method, path)) {
      next();
      return;
    }
    next(blocked(stage));
  };
}
