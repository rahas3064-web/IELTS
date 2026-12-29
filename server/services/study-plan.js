import { createHash } from "node:crypto";
import { addDays, tehranDay, tehranWeekStart, weekdayIndex } from "../core/tehran-time.js";
import { practiceAccess, setIsOpen } from "./entitlements.js";

export const planSettings = {
  minutes: [10, 240],
  defaultDays: [0, 1, 2, 3, 4],
};

export async function activeStudyPlan(db, userId) {
  const { rows } = await db.query(
    "select id, inputs from study_plans where user_id = $1 and status = 'active' order by week_start desc, created_at desc limit 1",
    [userId],
  );
  return rows[0] ?? null;
}

export async function eligiblePlanSets(db, userId, now, examType) {
  const { maxPart } = await practiceAccess(db, userId, now);
  // Only activities whose complete interaction and local scoring the current
  // Practice page supports are schedulable. It has no listening audio player,
  // and scoring work for productive skills requires separate evaluation.
  const { rows: catalogue } = await db.query(
    `select p.id, p.title_fa, p.title_en, p.skill, p.kind, p.est_minutes, p.part_no, p.is_free, p.question_type
     from practice_sets p join practice_set_items link on link.set_id = p.id
     join content_items i on i.id = link.item_id
     left join content_passages passage on passage.id = i.passage_id and passage.status = 'published' and not passage.is_dev_fixture
       and passage.skill = i.skill and (passage.exam_type = 'both' or passage.exam_type = $1)
     where p.status = 'published' and not p.is_dev_fixture and p.skill = 'reading'
       and (p.exam_type = 'both' or p.exam_type = $1)
     group by p.id
     having bool_and(i.status = 'published' and not i.is_dev_fixture and i.skill = p.skill
       and (i.exam_type = 'both' or coalesce(i.exam_type = $1, false))
       and i.audio_id is null and (i.passage_id is null or passage.id is not null)
       and btrim(coalesce(i.stem ->> 'prompt', '')) <> ''
       and btrim(coalesce(i.answer_key ->> 'correct', '')) <> '')
     order by p.est_minutes, p.id`, [examType],
  );
  return catalogue.filter((set) => setIsOpen(set, maxPart));
}

export async function loadPlanPreview(db, { userId, now, preferences, evidence, current }) {
  const { rows: [profile] } = await db.query(
    `select exam_type, target_band, daily_minutes, study_days,
            case when exam_date_precision = 'exact' then to_char(exam_date, 'YYYY-MM-DD') end as exam_date
     from learner_profiles where user_id = $1`, [userId],
  );
  const today = tehranDay(now);
  const dailyMinutes = preferences?.dailyMinutes ?? current?.inputs.dailyMinutes ?? profile?.daily_minutes ?? 15;
  const studyDays = [...new Set(preferences?.studyDays ?? current?.inputs.studyDays ??
    (profile?.study_days?.length ? profile.study_days : planSettings.defaultDays))].sort();
  const examType = profile?.exam_type ?? null;
  const targetBand = profile?.target_band == null ? null : Number(profile.target_band);
  const examDate = profile?.exam_date ?? null;
  const catalogue = await eligiblePlanSets(db, userId, now, examType);
  const { rows: preserved } = current ? await db.query(
    `select id, to_char(day, 'YYYY-MM-DD') as day, ref_id, minutes, status
     from plan_tasks where plan_id = $1 and (status = 'done' or (status = 'pending' and day < $2::date))
     order by day, sort, id`, [current.id, today],
  ) : { rows: [] };
  const reviewing = new Set(evidence?.missedReadingTypes ?? []);
  const used = new Set(preserved.map((task) => task.ref_id));
  const options = catalogue.filter((set) => set.est_minutes <= 240 && !used.has(set.id))
    .sort((a, b) => Number(reviewing.has(b.question_type)) - Number(reviewing.has(a.question_type)));
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(today, index);
    const completed = preserved.filter((task) => task.day === day && task.status === "done");
    const state = examDate && day >= examDate ? "exam" : studyDays.includes(weekdayIndex(day)) ? "study" : "rest";
    const remaining = dailyMinutes - completed.reduce((total, task) => total + task.minutes, 0);
    return { day, state, tasks: [], completedCount: completed.length, remaining };
  });
  const study = days.filter((day) => day.state === "study");
  for (const set of options) {
    const target = study.filter((day) => day.remaining >= set.est_minutes)
      .sort((a, b) => a.tasks.length - b.tasks.length)[0];
    if (!target) continue;
    const review = reviewing.has(set.question_type);
    target.tasks.push({
      setId: set.id, titleFa: set.title_fa, titleEn: set.title_en, skill: set.skill, kind: set.kind,
      minutes: set.est_minutes,
      whyFa: review ? "مرور نوع سؤالی که در تعیین‌سطح اشتباه جواب دادی." : null,
      whyEn: review ? "Practise a question type you missed in placement." : null,
    });
    target.remaining -= set.est_minutes;
  }
  const result = {
    today, examType, targetBand, examDate, dailyMinutes, studyDays, days: days.map(({ remaining, ...day }) => day),
    sourceId: evidence?.attemptId ?? null,
    supportedBands: (evidence?.skills ?? []).filter((skill) => skill.bandEstimate === "shown")
      .map(({ skill, band }) => ({ skill, band })),
    hasPlan: Boolean(current),
    scheduledMinutes: days.flatMap(({ tasks }) => tasks).reduce((total, task) => total + task.minutes, 0),
  };
  const version = createHash("sha256").update(JSON.stringify([userId, current?.id, current?.inputs.confirmation, preserved, result])).digest("hex");
  return { ...result, version };
}

export async function confirmStudyPlan(tx, { userId, now, current, preview }) {
  const { today, dailyMinutes, studyDays, days, sourceId, version } = preview;
  const inputs = {
    scheduleVersion: "rolling-v1", dailyMinutes, studyDays, sourceId,
    schedule: days.map(({ day, state }) => ({ day, state })), confirmation: version,
  };
  let id = current?.id;
  if (id) {
    await tx.query("update study_plans set inputs = $2::jsonb where id = $1", [id, JSON.stringify(inputs)]);
    await tx.query("update plan_tasks set status = 'skipped' where plan_id = $1 and day >= $2::date and status = 'pending'", [id, today]);
  } else {
    const { rows: [plan] } = await tx.query(
      "insert into study_plans (user_id, week_start, path, phase, inputs) values ($1,$2,'auto',1,$3::jsonb) returning id",
      [userId, tehranWeekStart(now), JSON.stringify(inputs)],
    );
    id = plan.id;
  }
  for (const { day, tasks } of days) {
    for (const [sort, task] of tasks.entries()) {
      await tx.query(
        `insert into plan_tasks (plan_id, day, sort, skill, kind, title_fa, title_en, minutes, original_day, match_rule, ref_type, ref_id, why_fa, why_en)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$2,'set','practice_set',$9,$10,$11)`,
        [id, day, sort, task.skill, task.kind, task.titleFa, task.titleEn, task.minutes, task.setId, task.whyFa, task.whyEn],
      );
    }
  }
  return id;
}
