// Panel frame summary (spec S2): everything the header and menu need in ONE query:
// unread count, streak, exam countdown and today's plan progress. Every sub-select
// is an index lookup (notifications (user_id, read_at), user_streaks pk, learner_profiles pk,
// study_plans (user_id, week_start) + plan_tasks (plan_id, day)).
import { addDays, tehranDay, tehranWeekStart } from "../core/tehran-time.js";
import { examCountdown } from "./exam-countdown.js";
import { buildPath, groupNodes } from "./path.js";
import { ACTIVITY_DAYS_SQL, computeStreak, dailyGoal, optionsFromRow } from "./streak.js";
import { familiarizationSql, mockEvidenceSql, placementSkillEvidenceSql, practiceEvidenceSql, validPlacementSql } from "./learning-evidence.js";
import { readingSet } from "./approved-reading.js";
import { eligiblePlanSets } from "./study-plan.js";

export function weekActivitySql() {
  return `
  select day::text, json_agg(json_build_object(
    'type', kind, 'sourceId', source_id, 'titleFa', title_fa, 'titleEn', title_en, 'skill', skill, 'completedAt', completed_at
  ) order by completed_at, source_id) as activities
  from (select kind, source_id, title_fa, title_en, skill, completed_at, day from (
      select 'lesson'::text as kind, lr.node_id as source_id, n.title_fa, null::text as title_en,
             null::text as skill, lr.completed_at,
             (lr.completed_at at time zone 'Asia/Tehran')::date as day
        from lesson_runs lr
        join path_nodes n on n.id = lr.node_id
        where lr.user_id = q.id and lr.completed_at is not null
      union all
      select 'practice', pa.id, ps.title_fa, ps.title_en, pa.skill, pa.completed_at,
             (pa.completed_at at time zone 'Asia/Tehran')::date
        from practice_attempts pa
        left join practice_sets ps on ps.id = pa.set_id
        where pa.user_id = q.id and pa.completed_at is not null
          and ${practiceEvidenceSql("pa")}
      union all
      select 'placement_skill', s.id, null::text, null::text, s.skill, s.completed_at,
             (s.completed_at at time zone 'Asia/Tehran')::date
        from placement_skill_attempts s
        join placement_attempts a on a.id = s.attempt_id
        where a.user_id = q.id and s.status = 'completed' and s.completed_at is not null
          and not (${familiarizationSql('a.version_id')}) and ${placementSkillEvidenceSql('s', 'a')}
      union all
      select 'mock_section', s.id, m.title_fa, m.title_en, s.skill, s.completed_at,
             (s.completed_at at time zone 'Asia/Tehran')::date
        from mock_section_attempts s
        join mock_attempts a on a.id = s.mock_attempt_id
        join mocks m on m.id = a.mock_id
        where a.user_id = q.id and s.status = 'completed' and s.completed_at is not null and ${mockEvidenceSql('s')}
    ) events
    where day is not null) as source
  where day between $3::date and $2::date group by day`;
}

const FRAME_SQL = `
  select
    (select count(*)::int from notifications where user_id = $1 and read_at is null) as unread_count,
    p.exam_type, p.study_days,
    coalesce((select value = 'true'::jsonb from system_settings where key = 'streak_skip_rest_days'), false) as skip_rest_days,
    (select coalesce(json_agg(d.day),'[]'::json) from (${ACTIVITY_DAYS_SQL}) d) as activity_days,
    exists(select 1 from practice_sets where id='${readingSet.id}' and status='published' and not is_dev_fixture) as starter_available,
    to_char(p.exam_date, 'YYYY-MM-DD') as exam_date,
    p.exam_date_precision,
    plan.total as plan_total,
    plan.done as plan_done,
    plan.tasks as plan_tasks,
    (select coalesce(json_agg(weekly), '[]'::json) from (${weekActivitySql()}) weekly) as week_activity,
    exists (select 1 from study_plans sp where sp.user_id = q.id and sp.status = 'active' and (sp.week_start = $3::date or sp.inputs->>'scheduleVersion' = 'rolling-v1')) as plan_exists,
    exists (
      select 1 from placement_attempts a where a.user_id = q.id and ${validPlacementSql("a")}
        and exists(select 1 from placement_versions v where v.id=a.version_id and v.exam_type=p.exam_type)
    ) as placement_done,
    (
      select sp.inputs from study_plans sp
      where sp.user_id = q.id and sp.status = 'active'
      order by sp.week_start desc limit 1
    ) as plan_inputs,
    (
      select coalesce(json_agg(json_build_object(
        'chapter_key', c.key, 'title_fa', c.title_fa, 'band_from', c.band_from, 'band_to', c.band_to,
        'id', n.id, 'kind', n.kind, 'node_title_fa', n.title_fa, 'premium', n.premium, 'demo_state', n.demo_state
      ) order by c.sort, n.sort), '[]'::json)
      from path_chapters c join path_nodes n on n.chapter_key = c.key
    ) as catalogue,
    (
      select coalesce(json_object_agg(pr.node_id, pr.state), '{}'::json)
      from path_node_progress pr where pr.user_id = q.id
    ) as progress,
    (
      select count(*)::int from lesson_runs lr
      where lr.user_id = q.id and lr.completed_at is not null
        and (lr.completed_at at time zone 'Asia/Tehran')::date = $2::date
    ) as goal_done
  from (select $1::uuid as id) q
  left join learner_profiles p on p.user_id = q.id
  cross join lateral (
    select count(*) filter (where t.status <> 'skipped')::int as total,
           count(*) filter (where t.status = 'done')::int as done,
           coalesce(json_agg(json_build_object(
             'id', t.id, 'titleFa', t.title_fa, 'titleEn', t.title_en,
             'skill', t.skill, 'kind', t.kind, 'minutes', t.minutes, 'status', t.status, 'sort', t.sort,
             'setId', case when t.ref_type = 'practice_set' then t.ref_id end
           ) order by t.sort, t.id), '[]'::json) as tasks
    from study_plans sp
    join plan_tasks t on t.plan_id = sp.id
    where sp.user_id = q.id and sp.status = 'active' and (sp.week_start = $3::date or sp.inputs->>'scheduleVersion' = 'rolling-v1') and t.day = $2::date and (t.status <> 'skipped' or not (sp.inputs ? 'confirmation'))
  ) plan`;

/**
 * @param {{query: Function}} db
 * @param {string} userId
 * @param {Date} now
 */
export async function loadFrame(db, userId, now) {
  const today = tehranDay(now);
  const start = tehranWeekStart(now);
  const { rows } = await db.query(FRAME_SQL, [userId, today, start]);
  const row = rows[0];
  const streak = computeStreak(row.activity_days, today, optionsFromRow(row));
  const starter = !row.placement_done && row.starter_available ? (await eligiblePlanSets(db,userId,now,row.exam_type)).find((set) => set.id === readingSet.id) : null;
  return {
    unreadCount: row.unread_count,
    streak,
    starterPractice: starter ? { id: starter.id, titleFa: starter.title_fa, titleEn: starter.title_en, minutes: starter.est_minutes } : null,
    examCountdown: examCountdown({ examDate: row.exam_date, precision: row.exam_date_precision }, today),
    planToday: { total: row.plan_total, done: row.plan_done },
    planDetails: { hasPlan: row.plan_exists, tasks: row.plan_tasks },
    week: weekSummary(start, today, row.week_activity ?? []),
    dailyGoal: dailyGoal(row.goal_done),
    path: pathFrom(row),
  };
}

// Weekly counts follow the production activity sources and use Tehran dates.
function weekSummary(start, today, rows) {
  const totals = new Map(rows.map(({ day, activities }) => [day, activities]));
  return { start, today, days: Array.from({ length: 7 }, (_, index) => {
    const date = addDays(start, index);
    return { date, activities: totals.get(date) ?? [] };
  }) };
}

function pathFrom(row) {
  const inputs = row.plan_inputs ?? null;
  const chapterFrom = inputs?.chapterFrom ?? null;
  const progress = row.progress ?? {};
  return buildPath({
    placementCompleted: Boolean(row.placement_done),
    plan: !row.placement_done || chapterFrom == null ? null : { chapterFrom: Number(chapterFrom), chapterTo: Number(inputs.chapterTo) },
    chapters: groupNodes(row.catalogue ?? []),
    progress,
  });
}
