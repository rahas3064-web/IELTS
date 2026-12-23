// Match only a persisted, due task owned by this learner, once per real practice attempt.
import { tehranDay, tehranWeekStart } from "../core/tehran-time.js";

export async function completeMatchedPlanTask(tx, { userId, attemptId, skill, setId, questionTypes, now }) {
  const today = tehranDay(now);
  const week = tehranWeekStart(now);
  const { rows } = await tx.query(
    `
    update plan_tasks t
    set status = 'done', done_at = $7, done_attempt_id = $3
    where t.status = 'pending' and t.id = (
      select candidate.id
      from plan_tasks candidate
      join study_plans p on p.id = candidate.plan_id
      where p.user_id = $1 and p.status = 'active'
        and (p.week_start = $8::date or p.inputs->>'scheduleVersion' = 'rolling-v1')
        and candidate.day <= $2::date and candidate.status = 'pending'
        and (
          (candidate.match_rule = 'skill' and candidate.skill = $4)
          or (candidate.match_rule = 'set' and candidate.ref_type = 'practice_set' and candidate.ref_id = $5::uuid)
          or (candidate.match_rule = 'skill_type' and candidate.skill = $4 and candidate.question_type = any($6::text[]))
        )
        and not exists (select 1 from plan_tasks done where done.done_attempt_id = $3)
      order by (candidate.day = $2::date) desc, candidate.day, candidate.sort, candidate.id
      limit 1
    )
    returning t.id
    `,
    [userId, today, attemptId, skill, setId, questionTypes, now, week],
  );
  return rows[0]?.id ?? null;
}
