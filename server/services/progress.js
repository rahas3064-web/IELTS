import { addDays, tehranDay } from "../core/tehran-time.js";
import { practiceEvidenceSql } from "./learning-evidence.js";
import { weekActivitySql } from "./frame.js";
import { practiceAccess, setIsOpen } from "./entitlements.js";

export const progressSkills = ["listening", "reading", "writing", "speaking"];
const pageSize = 8;

const attemptsSql = `
  select a.id, a.skill, a.set_id, a.completed_at, s.title_fa, s.title_en,
    case when a.status = 'scored' and a.skill in ('listening','reading') then a.raw_score end as raw_score,
    case when a.status = 'scored' and a.skill in ('listening','reading') then a.max_score end as max_score,
    s.exam_type, s.status as set_status, s.updated_at as set_updated
  from practice_attempts a join practice_sets s on s.id = a.set_id
  join learner_profiles p on p.user_id = a.user_id
  where a.user_id = $1 and not s.is_dev_fixture and (s.exam_type = 'both' or s.exam_type = p.exam_type)
    and (a.completed_at at time zone 'Asia/Tehran')::date between $2::date and $3::date
    and a.status in ('scored','scoring_failed','submitted')
    and ${practiceEvidenceSql("a")}`;

function practiceResult(row) {
  return row ? {
    id: row.id, raw: row.raw_score, total: row.max_score, date: row.completed_at, fa: row.title_fa, en: row.title_en,
  } : null;
}

async function comparable(db, rows) {
  const [last, earlier] = rows;
  if (!earlier || !last.max_score || last.max_score !== earlier.max_score || last.set_id !== earlier.set_id || last.exam_type === "both" || last.set_status !== "published" ||
      new Date(last.set_updated) > new Date(earlier.completed_at)) return null;
  // A set name alone is insufficient. Verify both full item identities and that
  // the current item records predate the earlier attempt.
  const { rows: proof } = await db.query(
    `select ans.attempt_id, array_agg(ans.item_id order by ans.item_id) as items
     from practice_answers ans join content_items i on i.id = ans.item_id
     join practice_set_items link on link.item_id = i.id and link.set_id = $3
     where ans.attempt_id in ($1,$2) and ans.is_correct is not null and length(btrim(coalesce(ans.answer->>'value',''))) > 0
       and i.status = 'published' and not i.is_dev_fixture and i.updated_at <= $4
     group by ans.attempt_id`, [last.id, earlier.id, last.set_id, earlier.completed_at],
  );
  if (proof.length !== 2 || proof.some((row) => row.items.length !== last.max_score) ||
      !proof[0].items.every((id, index) => id === proof[1].items[index])) return null;
  return { before: practiceResult(earlier), after: practiceResult(last) };
}

async function latestMistake(db, userId, last, maxPart) {
  if (!last?.max_score) return null;
  const { rows: [set] } = await db.query(
    "select id, part_no, is_free from practice_sets where id=$1 and status='published' and not is_dev_fixture", [last.set_id],
  );
  if (!set || !setIsOpen(set, maxPart)) return null;
  const { rows: [result] } = await db.query(
    `select qt.name_fa as "typeFa", qt.name_en as "typeEn", i.stem->>'prompt' as prompt,
            ans.answer->>'value' as answer, i.answer_key->>'correct' as correct, i.explanation_fa as "explanationFa"
     from practice_answers ans join practice_attempts a on a.id = ans.attempt_id
     join practice_set_items link on link.set_id = a.set_id and link.item_id = ans.item_id
     join content_items i on i.id = ans.item_id
     left join question_types qt on qt.key = i.question_type
     where a.id = $1 and a.user_id = $2 and a.completed_at is not null and a.status = 'scored'
       and ans.is_correct = false and i.status='published' and not i.is_dev_fixture and i.updated_at <= a.completed_at
       and btrim(coalesce(ans.answer->>'value','')) <> '' and btrim(coalesce(i.answer_key->>'correct','')) <> ''
     order by link.sort, i.id limit 1`, [last.id, userId],
  );
  return result ?? null;
}

export async function loadProgress(db, { userId, now, assessment, period, skill, page }) {
  const today = tehranDay(now);
  const from = period === "all" ? "0001-01-01" : addDays(today, 1 - Number(period));
  const { rows: [profile] } = await db.query(
    `select target_band, exam_type, case when exam_date_precision = 'exact'
     then to_char(exam_date,'YYYY-MM-DD') end exam_date from learner_profiles where user_id=$1`, [userId],
  );
  const { rows: [totals] } = await db.query(
    `select count(*)::int as days, coalesce(sum(json_array_length(weekly.activities)),0)::int as work,
       coalesce(json_object_agg(weekly.day, json_array_length(weekly.activities))
         filter (where weekly.day::date >= $4::date), '{}'::json) as week
     from (select $1::uuid as id) q cross join lateral (${weekActivitySql()}) weekly`, [userId, today, from, addDays(today,-6)],
  );
  const { rows: [plan] } = await db.query(
    `select count(*)::int as assigned, count(*) filter (where t.status='done')::int as done
     from plan_tasks t join study_plans p on p.id=t.plan_id
     where p.user_id=$1 and t.day between $2::date and $3::date and t.status <> 'skipped'
       and (p.status='active' or t.status='done')`, [userId, from, today],
  );
  const { rows: latest } = await db.query(
    `with attempts as (${attemptsSql}), ranked as (
      select *, count(*) over (partition by skill)::int count,
       row_number() over (partition by skill order by completed_at desc,id desc) as rank from attempts
    ) select * from ranked where rank <= 2 order by skill, rank`, [userId, from, today],
  );
  const resultInPeriod = assessment && tehranDay(assessment.completedAt) >= from && tehranDay(assessment.completedAt) <= today;
  const skills = progressSkills.map((name) => {
    const current = latest.find((row) => row.skill === name);
    const evidence = resultInPeriod && assessment.skills.find((row) => row.skill === name);
    return {
      skill: name, count: current?.count ?? 0, practice: practiceResult(current),
      assessment: evidence && (evidence.bandEstimate === "shown" || evidence.maxScore > 0)
        ? { band: evidence.band, raw: evidence.rawScore, total: evidence.maxScore, date: assessment.completedAt }
        : null,
    };
  });
  const access = await practiceAccess(db, userId, now);
  const { rows: available } = await db.query(
    `select s.id,s.skill,s.is_free,s.part_no from practice_sets s
     where s.status='published' and not s.is_dev_fixture and (s.exam_type='both' or s.exam_type=$1)
       and exists (select 1 from practice_set_items x join content_items i on i.id=x.item_id
                   where x.set_id=s.id and i.status='published' and not i.is_dev_fixture)
     order by s.skill,s.id`, [profile?.exam_type ?? null],
  );
  const open = available.filter((set) => setIsOpen(set, access.maxPart));
  const previous = latest.filter((row) => row.skill === skill);
  const preferred = open.find((set) => set.id === previous[0]?.set_id) ?? open.find((set) => set.skill === skill);
  const suggested = preferred ?? (!assessment && latest.length > 0 ? open.find((set) => set.skill === latest[0].skill) ?? open[0] : null);
  let detail = null;
  if (skill) {
    const { rows } = await db.query(
      `select * from (${attemptsSql}) attempts where skill=$4 order by completed_at desc,id desc limit $5 offset $6`,
      [userId, from, today, skill, pageSize + 1, page * pageSize],
    );
    detail = {
      history: rows.slice(0,pageSize).map(practiceResult), hasMore: rows.length > pageSize,
      comparison: await comparable(db, previous), mistake: await latestMistake(db, userId, previous[0], access.maxPart),
    };
  }
  return {
    target: profile?.target_band == null ? null : Number(profile.target_band), examDate: profile?.exam_date ?? null,
    hasAssessment: Boolean(assessment?.skills.some((row) => row.maxScore > 0 || row.bandEstimate === "shown")), studyDays: totals.days, completedWork: totals.work, plan,
    week: Array.from({ length: 7 }, (_, index) => {
      const day = addDays(today, index - 6);
      return { day, count: totals.week[day] ?? 0 };
    }),
    skills, detail,
    action: suggested ? { type: "practice", href: "/app/practice?set=" + suggested.id }
      : !assessment || !open.length ? { type: "placement", href: "/app/placement/intro" }
        : { type: "practice", href: "/app/practice" },
  };
}
