// Week calendar reads. A day is active only when the same completion predicate
// the streak uses has a persisted row. Plan tasks and open attempts are absent.
import { addDays } from "../core/tehran-time.js";
import { completedExecutionsSql, practiceCountsPredicate } from "./streak.js";

function userSql(userIdSql) {
  if (userIdSql !== "$1" && userIdSql !== "q.id") throw new Error("invalid activity user expression");
  return userIdSql;
}

/** Completion rows for one learner. The caller filters the Tehran dates. */
export function completionEventsSql(userIdSql) {
  const user = userSql(userIdSql);
  return `
    select kind, source_id, title_fa, title_en, skill, completed_at, day from (
      select 'lesson'::text as kind, lr.node_id as source_id, n.title_fa, null::text as title_en,
             null::text as skill, lr.completed_at,
             (lr.completed_at at time zone 'Asia/Tehran')::date as day
        from lesson_runs lr
        join path_nodes n on n.id = lr.node_id
        where lr.user_id = ${user} and lr.completed_at is not null
      union all
      select 'lesson', e.id, v.content #>> '{title,fa}', v.content #>> '{title,en}',
             v.content ->> 'skill', e.completed_at, (e.completed_at at time zone 'Asia/Tehran')::date
        from (${completedExecutionsSql(user)}) e
        join curriculum_lesson_versions v on v.id = e.lesson_version_id
      union all
      select 'practice', pa.id, ps.title_fa, ps.title_en, pa.skill, pa.completed_at,
             (pa.completed_at at time zone 'Asia/Tehran')::date
        from practice_attempts pa
        left join practice_sets ps on ps.id = pa.set_id
        where pa.user_id = ${user} and pa.completed_at is not null
          and ${practiceCountsPredicate("pa")}
      union all
      select 'placement_skill', s.id, null::text, null::text, s.skill, s.completed_at,
             (s.completed_at at time zone 'Asia/Tehran')::date
        from placement_skill_attempts s
        join placement_attempts a on a.id = s.attempt_id
        where a.user_id = ${user} and s.status = 'completed' and s.completed_at is not null
      union all
      select 'mock_section', s.id, m.title_fa, m.title_en, s.skill, s.completed_at,
             (s.completed_at at time zone 'Asia/Tehran')::date
        from mock_section_attempts s
        join mock_attempts a on a.id = s.mock_attempt_id
        join mocks m on m.id = a.mock_id
        where a.user_id = ${user} and s.status = 'completed' and s.completed_at is not null
    ) events
    where day is not null`;
}

/**
 * Seven Tehran days beginning Saturday, each with only that day's completions.
 * @param {string} start week start YYYY-MM-DD
 * @param {string} today
 * @param {ReadonlyArray<{day: string, type: string, sourceId: string, titleFa: string|null, titleEn: string|null, skill: string|null, completedAt: string}>} events
 */
export function weekCalendar(start, today, events) {
  const byDay = new Map();
  for (const event of events) {
    const list = byDay.get(event.day) ?? [];
    list.push({
      type: event.type,
      sourceId: event.sourceId,
      titleFa: event.titleFa ?? null,
      titleEn: event.titleEn ?? null,
      skill: event.skill ?? null,
      completedAt: event.completedAt == null ? null : String(event.completedAt),
    });
    byDay.set(event.day, list);
  }
  return {
    start,
    today,
    days: Array.from({ length: 7 }, (_, index) => {
      const date = addDays(start, index);
      return { date, activities: byDay.get(date) ?? [] };
    }),
  };
}
