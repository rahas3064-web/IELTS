// Streak service. A Tehran calendar day counts when a persisted completion exists:
// a finished lesson, placement skill, or mock section, or a practice attempt whose
// completion is not a blank scoring failure. `user_streaks` is a cache of that set.
//
// One inactive day inside any rolling seven Tehran days is forgiven and adds nothing
// to `current`. A second inactive day one to six days away breaks the suffix. Today
// with no completion is pending, not inactive. `best` is the longest such suffix and
// the stored value never decreases.
//
// Rest-day exemption (system_settings 'streak_skip_rest_days', default false): days
// whose weekday (0 = Saturday) is not one of the learner's study days are transparent.
// They neither count, nor break the run, nor use the grace allowance. Activity on a
// rest day is not counted either. `activeToday` means today is a counted day.
import { addDays, daysBetween, tehranDay, weekdayIndex } from "../core/tehran-time.js";

/** @typedef {{skipRestDays?: boolean, studyDays?: ReadonlyArray<number>}} StreakOptions */
/** @typedef {{current: number, best: number, activeToday: boolean}} Streak */

/** Today's lesson goal is always out of 3, never above 3 and never negative. */
export function dailyGoal(done) {
  const value = Number(done);
  const safe = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  return { done: Math.min(3, safe), total: 3 };
}

/** @param {string} day @param {StreakOptions} opts */
const isRestDay = (day, { skipRestDays = false, studyDays = [] }) =>
  skipRestDays && !studyDays.includes(weekdayIndex(day));

/**
 * Distinct, sorted, valid days that count toward the streak (not after today, not exempt).
 * @param {ReadonlyArray<string>} days @param {string} today @param {StreakOptions} opts
 * @returns {string[]}
 */
export function countedDays(days, today, opts) {
  addDays(today, 0); // validates the calendar day (TypeError otherwise)
  const valid = days.map((day) => {
    addDays(day, 0);
    return day;
  });
  return [...new Set(valid)].filter((day) => day <= today && !isRestDay(day, opts)).sort();
}

/** Two inactive days share a rolling seven-day window when they are 1 to 6 days apart. */
function missesConflict(earlier, later) {
  const apart = daysBetween(earlier, later);
  return apart >= 1 && apart <= 6;
}

/**
 * Active days in the suffix ending at `today`. An empty today is pending.
 * One inactive day is kept and adds 0; a second inactive day inside its window stops the walk.
 * @param {string[]} counted sorted Tehran days
 */
function currentRun(counted, today, opts) {
  if (counted.length === 0) return 0;
  const counts = new Set(counted);
  const earliest = counted[0];
  if (today < earliest) return 0;
  let run = 0;
  const misses = [];
  for (let cursor = today; cursor >= earliest; cursor = addDays(cursor, -1)) {
    if (isRestDay(cursor, opts)) continue;
    if (counts.has(cursor)) {
      run += 1;
      continue;
    }
    if (cursor === today) continue;
    if (misses.some((miss) => missesConflict(cursor, miss))) break;
    misses.push(cursor);
  }
  return run;
}

function longestRun(counted, opts) {
  return counted.reduce((best, day) => Math.max(best, currentRun(counted, day, opts)), 0);
}

/**
 * Pure streak computation.
 * @param {ReadonlyArray<string>} days distinct Tehran days 'YYYY-MM-DD' with activity
 * @param {string} today Tehran day 'YYYY-MM-DD'
 * @param {StreakOptions} [options]
 * @returns {Streak}
 */
export function computeStreak(days, today, { skipRestDays = false, studyDays = [] } = {}) {
  const opts = { skipRestDays, studyDays };
  const counted = countedDays(days, today, opts);
  return {
    current: currentRun(counted, today, opts),
    best: longestRun(counted, opts),
    activeToday: counted.includes(today),
  };
}

// ------------------------------------------------------------------ database

const SETTINGS_COLUMNS = `
  coalesce((select value = 'true'::jsonb from system_settings where key = 'streak_skip_rest_days'), false) as skip_rest_days,
  (select study_days from learner_profiles where user_id = $1) as study_days`;

/** A scoring_failed practice attempt counts only when an answer value is non-blank. */
export function practiceCountsPredicate(alias) {
  return `(
    ${alias}.status <> 'scoring_failed'
    or exists (
      select 1 from practice_answers ans
      where ans.attempt_id = ${alias}.id
        and length(btrim(coalesce(ans.answer->>'value', ''))) > 0
    )
  )`;
}

/** Only executions with a receipt count. @param {"$1"|"q.id"} userIdSql */
export function completedExecutionsSql(userIdSql) {
  if (userIdSql !== "$1" && userIdSql !== "q.id") throw new Error("invalid activity user expression");
  return `select e.id, e.lesson_version_id, e.completed_at
    from curriculum_executions e
    join curriculum_completion_receipts r on r.execution_id = e.id
    where e.user_id = ${userIdSql} and e.completed_at is not null`;
}

/** Tehran days backed by a persisted completion. @param {"$1"|"q.id"} userIdSql */
export function activityDaysSql(userIdSql) {
  if (userIdSql !== "$1" && userIdSql !== "q.id") throw new Error("invalid activity-day user expression");
  return `
    select to_char(d, 'YYYY-MM-DD') as day from (
      select (pa.completed_at at time zone 'Asia/Tehran')::date as d
        from practice_attempts pa
        where pa.user_id = ${userIdSql} and pa.completed_at is not null
          and ${practiceCountsPredicate("pa")}
      union
      select (s.completed_at at time zone 'Asia/Tehran')::date
        from placement_skill_attempts s join placement_attempts a on a.id = s.attempt_id
        where a.user_id = ${userIdSql} and s.status = 'completed' and s.completed_at is not null
      union
      select (s.completed_at at time zone 'Asia/Tehran')::date
        from mock_section_attempts s join mock_attempts a on a.id = s.mock_attempt_id
        where a.user_id = ${userIdSql} and s.status = 'completed' and s.completed_at is not null
      union
      select (completed_at at time zone 'Asia/Tehran')::date
        from lesson_runs where user_id = ${userIdSql} and completed_at is not null
      union
      select (completed_at at time zone 'Asia/Tehran')::date
        from (${completedExecutionsSql(userIdSql)}) completed
    ) days
    where d is not null`;
}

const ACTIVITY_DAYS_SQL = `${activityDaysSql("$1")} order by 1`;

/** @param {{skip_rest_days?: boolean, study_days?: unknown[]|null}} row @returns {StreakOptions} */
export const optionsFromRow = (row) => ({
  skipRestDays: row.skip_rest_days === true,
  studyDays: (row.study_days ?? []).map(Number),
});

/**
 * Recompute and upsert the streak cache from persisted completions. Call it inside
 * the transaction that stamps the completion, after that stamp, so the cache commits
 * or rolls back with it. A call with no matching completion row does not invent a day.
 * @param {{query: Function}} tx a transaction (or any queryable)
 * @param {string} userId
 * @param {Date|string|number} completedAt the completion instant; its Tehran day is "today"
 * @returns {Promise<Streak & {lastActiveDay: string|null}>}
 */
export async function recordActivity(tx, userId, completedAt) {
  const today = tehranDay(completedAt);
  const { rows: dayRows } = await tx.query(ACTIVITY_DAYS_SQL, [userId]);
  const { rows: settingRows } = await tx.query(
    `select ${SETTINGS_COLUMNS}, (select best from user_streaks where user_id = $1) as stored_best`,
    [userId],
  );
  const opts = optionsFromRow(settingRows[0] ?? {});
  const days = dayRows.map((row) => row.day);
  const streak = computeStreak(days, today, opts);
  const storedBest = Number(settingRows[0]?.stored_best ?? 0);
  const best = Math.max(storedBest, streak.best);
  const lastActiveDay = countedDays(days, today, opts).at(-1) ?? null;

  const { rows } = await tx.query(
    `insert into user_streaks (user_id, current, best, last_active_day)
     values ($1, $2, $3, $4::date)
     on conflict (user_id) do update
       set current = excluded.current,
           best = greatest(user_streaks.best, excluded.best),
           last_active_day = excluded.last_active_day
     returning current, best`,
    [userId, streak.current, best, lastActiveDay],
  );
  return { current: rows[0].current, best: rows[0].best, activeToday: streak.activeToday, lastActiveDay };
}

/**
 * The streak to display now, recomputed from persisted completions. The stored
 * `best` is kept when it is higher than the recomputed run.
 * @param {{query: Function}} db
 * @param {string} userId
 * @param {Date} now
 * @returns {Promise<Streak>}
 */
export async function getStreak(db, userId, now) {
  const today = tehranDay(now);
  const { rows: dayRows } = await db.query(ACTIVITY_DAYS_SQL, [userId]);
  const { rows } = await db.query(
    `select (select best from user_streaks where user_id = $1) as stored_best, ${SETTINGS_COLUMNS}`,
    [userId],
  );
  const row = rows[0] ?? {};
  const streak = computeStreak(dayRows.map((day) => day.day), today, optionsFromRow(row));
  const storedBest = Number(row.stored_best ?? 0);
  return { current: streak.current, best: Math.max(storedBest, streak.best), activeToday: streak.activeToday };
}
