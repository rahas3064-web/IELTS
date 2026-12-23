// Badge catalogue and unlocks. Criteria stay empty until a rule is approved.
// Nothing here invents a badge or unlocks one from a page view.

/** @typedef {{ key: string, match: (event: { activityType: string, sourceId: string, userId: string }) => { sourceType: string, sourceId: string } | null }} BadgeCriterion */

/** Approved categories, with no live rules yet. */
export const BADGE_CATEGORIES = Object.freeze(["skill", "consistency", "chapter", "special"]);

/** Live criteria. Add a rule here only after its condition is approved. */
export const BADGE_CRITERIA = Object.freeze([]);

/**
 * Unlock badges whose active definition and approved criterion both match.
 * A second call for the same learner and badge does nothing.
 * @param {{query: Function}} tx
 * @param {{ userId: string, activityType: string, sourceId: string }} event
 * @param {readonly BadgeCriterion[]} [criteria]
 */
export async function considerBadges(tx, event, criteria = BADGE_CRITERIA) {
  const unlocked = [];
  for (const criterion of criteria) {
    const match = criterion.match(event);
    if (!match) continue;
    const { rows } = await tx.query(
      `insert into badge_unlocks (user_id, badge_id, source_type, source_id)
       select $1, d.id, $3, $4
       from badge_definitions d
       where d.key = $2 and d.active
       on conflict (user_id, badge_id) do nothing
       returning id`,
      [event.userId, criterion.key, match.sourceType, match.sourceId],
    );
    if (rows[0]) unlocked.push(rows[0].id);
  }
  return unlocked;
}
