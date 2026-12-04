// A newly verified phone carries its signup token in router state, never in the URL.

export type SignupHandoff = { signupToken: string; phone: string };

/** @returns the token from a login redirect, or null when the state is missing or unsafe. */
export function readSignupHandoff(state: unknown): SignupHandoff | null {
  if (!state || typeof state !== "object") return null;
  const record = state as { signupToken?: unknown; phone?: unknown };
  const signupToken = record.signupToken;
  const phone = record.phone;
  if (typeof signupToken !== "string" || signupToken.length < 1 || signupToken.length > 2048) return null;
  if (typeof phone !== "string" || phone.length < 1 || phone.length > 40) return null;
  return { signupToken, phone };
}
