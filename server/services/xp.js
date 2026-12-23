// XP ledger. The live policy has no amounts: an unconfigured type writes nothing.
// Activate a type by setting a positive integer base, and a bonus only with an
// explicit result threshold. Callers never supply the points.

/** @typedef {{ base: number, bonus?: { amount: number, minBand?: number, minRatio?: number } | null }} XpRule */
/** @typedef {Record<string, XpRule | null>} XpPolicy */

/** Live award policy. All types stay inactive until amounts are approved. */
export const XP_POLICY = Object.freeze({
  lesson: null,
  practice: null,
  placement_skill: null,
  mock_section: null,
});

/**
 * Points for one completion, or null when the type is inactive or the attempt
 * does not qualify. A scoring failure with a real answer can earn base only.
 * @param {XpPolicy} policy
 * @param {{ activityType: string, scoringFailed?: boolean, hasSubmittedAnswer?: boolean, band?: number|null, raw?: number|null, max?: number|null }} event
 */
export function quoteXp(policy, event) {
  const rule = policy?.[event.activityType];
  if (!rule || !Number.isInteger(rule.base) || rule.base <= 0) return null;
  if (event.scoringFailed && !event.hasSubmittedAnswer) return null;
  const bonusRule = rule.bonus;
  const hasThreshold = bonusRule != null && (bonusRule.minBand != null || bonusRule.minRatio != null);
  let bonus = 0;
  if (!event.scoringFailed && hasThreshold && Number.isInteger(bonusRule.amount) && bonusRule.amount > 0) {
    const band = event.band == null ? null : Number(event.band);
    const raw = event.raw == null ? null : Number(event.raw);
    const max = event.max == null ? null : Number(event.max);
    const bandOk = bonusRule.minBand == null || (band != null && band >= bonusRule.minBand);
    const ratioOk = bonusRule.minRatio == null || (raw != null && max != null && max > 0 && raw / max >= bonusRule.minRatio);
    if (bandOk && ratioOk) bonus = bonusRule.amount;
  }
  return { base: rule.base, bonus, total: rule.base + bonus };
}

/**
 * Insert one ledger row. A repeat of the same source is a no-op.
 * @param {{query: Function}} tx
 * @param {{ userId: string, activityType: string, sourceId: string, scoringFailed?: boolean, hasSubmittedAnswer?: boolean, band?: number|null, raw?: number|null, max?: number|null }} event
 * @param {XpPolicy} [policy]
 */
export async function awardXp(tx, event, policy = XP_POLICY) {
  const quote = quoteXp(policy, event);
  if (!quote) return null;
  const { rows } = await tx.query(
    `insert into xp_ledger (user_id, activity_type, source_id, base_xp, bonus_xp, total_xp)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (activity_type, source_id) do nothing
     returning id, total_xp`,
    [event.userId, event.activityType, event.sourceId, quote.base, quote.bonus, quote.total],
  );
  return rows[0] ?? null;
}

/** @returns {Promise<{total: number}|null>} null when the learner has no ledger rows */
export async function xpBalance(db, userId) {
  const { rows } = await db.query(
    "select count(*)::int as n, coalesce(sum(total_xp), 0)::int as total from xp_ledger where user_id = $1",
    [userId],
  );
  if (!rows[0] || rows[0].n === 0) return null;
  return { total: rows[0].total };
}
