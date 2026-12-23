// One transactional tail for a real completion: XP (if configured), badges
// (if a criterion matches), then the existing streak recompute.
import { considerBadges } from "./badges.js";
import { recordActivity } from "./streak.js";
import { awardXp } from "./xp.js";

/**
 * @param {{query: Function}} tx
 * @param {{ userId: string, activityType: string, sourceId: string, scoringFailed?: boolean, hasSubmittedAnswer?: boolean, band?: number|null, raw?: number|null, max?: number|null }} event
 * @param {Date|string|number} completedAt
 */
export async function recordCompletion(tx, event, completedAt) {
  await awardXp(tx, event);
  await considerBadges(tx, event);
  return recordActivity(tx, event.userId, completedAt);
}
