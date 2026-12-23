// Panel frame summary: everything the header and menu need in ONE query.
// The streak is recomputed from persisted completion days in that same query;
// user_streaks.best is only the floor that recomputation must not go under.
import { tehranDay, tehranWeekStart } from "../core/tehran-time.js";
import { completionEventsSql, weekCalendar } from "./activity.js";
import { examCountdown } from "./exam-countdown.js";
import { buildPath, groupNodes } from "./path.js";
import { activityDaysSql, completedExecutionsSql, computeStreak, dailyGoal, optionsFromRow } from "./streak.js";

const FRAME_SQL = `
  select
    (select count(*)::int from notifications where user_id = $1 and read_at is null) as unread_count,
    s.best as streak_best,
    (
      select coalesce(json_agg(activity.day order by activity.day), '[]'::json)
      from (${activityDaysSql("q.id")}) activity
    ) as activity_days,
    coalesce((select value = 'true'::jsonb from system_settings where key = 'streak_skip_rest_days'), false) as skip_rest_days,
    p.study_days,
    to_char(p.exam_date, 'YYYY-MM-DD') as exam_date,
    p.exam_date_precision,
    plan.total as plan_total,
    plan.done as plan_done,
    plan.tasks as plan_tasks,
    plan.has_plan as plan_has,
    exists (
      select 1 from placement_attempts a where a.user_id = q.id and a.status = 'completed'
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
    ) + (
      select count(*)::int from (${completedExecutionsSql("q.id")}) completed
      where (completed_at at time zone 'Asia/Tehran')::date = $2::date
    ) as goal_done,
    (
      select coalesce(json_agg(json_build_object(
        'day', to_char(e.day, 'YYYY-MM-DD'),
        'type', e.kind,
        'sourceId', e.source_id,
        'titleFa', e.title_fa,
        'titleEn', e.title_en,
        'skill', e.skill,
        'completedAt', e.completed_at
      ) order by e.completed_at), '[]'::json)
      from (${completionEventsSql("q.id")}) e
      where e.day between $3::date and ($3::date + 6)
    ) as week_events,
    (
      select json_build_object('n', count(*)::int, 'total', coalesce(sum(total_xp), 0)::int)
      from xp_ledger where user_id = q.id
    ) as xp_balance,
    (
      select coalesce(json_agg(json_build_object(
        'key', d.key,
        'category', d.category,
        'titleFa', d.title_fa,
        'titleEn', d.title_en,
        'sourceType', u.source_type,
        'sourceId', u.source_id,
        'unlockedAt', u.unlocked_at
      ) order by u.unlocked_at desc, u.id), '[]'::json)
      from badge_unlocks u
      join badge_definitions d on d.id = u.badge_id
      where u.user_id = q.id
    ) as badges
  from (select $1::uuid as id) q
  left join learner_profiles p on p.user_id = q.id
  left join user_streaks s on s.user_id = q.id
  cross join lateral (
    select count(*) filter (where t.status <> 'skipped')::int as total,
           count(*) filter (where t.status = 'done')::int as done,
           coalesce(
             json_agg(
               json_build_object(
                 'id', t.id,
                 'titleFa', t.title_fa,
                 'titleEn', t.title_en,
                 'skill', t.skill,
                 'minutes', t.minutes,
                 'status', t.status,
                 'sort', t.sort
               )
               order by t.sort, t.id
             ) filter (where t.id is not null),
             '[]'::json
           ) as tasks,
           exists (
             select 1 from study_plans week_plan
             where week_plan.user_id = q.id and week_plan.status = 'active' and (week_plan.week_start = $3::date or (week_plan.inputs->>'scheduleVersion' = 'rolling-v1' and exists (select 1 from plan_tasks scheduled where scheduled.plan_id = week_plan.id and scheduled.day >= $2::date)))
           ) as has_plan
    from study_plans sp
    join plan_tasks t on t.plan_id = sp.id
    where sp.user_id = q.id and sp.status = 'active' and (sp.week_start = $3::date or sp.inputs->>'scheduleVersion' = 'rolling-v1') and t.day = $2::date
  ) plan`;

/**
 * @param {{query: Function}} db
 * @param {string} userId
 * @param {Date} now
 */
export async function loadFrame(db, userId, now) {
  const today = tehranDay(now);
  const weekStart = tehranWeekStart(now);
  const { rows } = await db.query(FRAME_SQL, [userId, today, weekStart]);
  const row = rows[0];
  const opts = optionsFromRow(row);
  const computed = computeStreak(Array.isArray(row.activity_days) ? row.activity_days : [], today, opts);
  const storedBest = row.streak_best == null ? 0 : Number(row.streak_best);
  const badges = Array.isArray(row.badges) ? row.badges : [];
  const xpCount = Number(row.xp_balance?.n ?? 0);
  return {
    unreadCount: row.unread_count,
    streak: { current: computed.current, best: Math.max(storedBest, computed.best), activeToday: computed.activeToday },
    week: weekCalendar(weekStart, today, Array.isArray(row.week_events) ? row.week_events : []),
    xp: xpCount > 0 ? { total: Number(row.xp_balance.total) } : null,
    latestBadge: badges[0] ?? null,
    badges,
    examCountdown: examCountdown({ examDate: row.exam_date, precision: row.exam_date_precision }, today),
    planToday: {
      total: row.plan_total,
      done: row.plan_done,
      hasPlan: Boolean(row.plan_has),
      tasks: Array.isArray(row.plan_tasks) ? row.plan_tasks : [],
    },
    dailyGoal: dailyGoal(row.goal_done),
    path: pathFrom(row),
  };
}

function pathFrom(row) {
  const inputs = row.plan_inputs ?? null;
  const chapterFrom = inputs?.chapterFrom ?? null;
  const progress = row.progress ?? {};
  return buildPath({
    placementCompleted: Boolean(row.placement_done),
    plan: chapterFrom == null ? null : { chapterFrom: Number(chapterFrom), chapterTo: Number(inputs.chapterTo) },
    chapters: groupNodes(row.catalogue ?? []),
    progress,
  });
}
