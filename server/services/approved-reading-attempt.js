import { ApiError } from "../core/errors.js";
import { completeMatchedPlanTask } from "./plan-completion.js";
import { readingSet } from "./approved-reading.js";

export async function ownedReadingAttempt(db, userId, id) {
  const { rows: [row] } = await db.query(
    `select id,status,raw_score,max_score from practice_attempts where id=$1 and user_id=$2 and set_id=$3`,
    [id,userId,readingSet.id],
  );
  if (!row) throw new ApiError(404, "not_found");
  return row;
}

export async function readingAttemptView(db, attempt) {
  const { rows } = await db.query(
    `select i.id,i.stem,i.answer_key,i.explanation_fa,i.explanation_en,p.body,p.title,ans.answer,ans.is_correct
     from practice_set_items link join content_items i on i.id=link.item_id
     join content_passages p on p.id=i.passage_id
     left join practice_answers ans on ans.attempt_id=$2 and ans.item_id=i.id
     where link.set_id=$1 and i.status='published' and not i.is_dev_fixture
       and p.status='published' and not p.is_dev_fixture order by link.sort`, [readingSet.id,attempt.id],
  );
  if (!rows.length) throw new ApiError(404, "not_found");
  const reviewed = attempt.status === "scored";
  const answered = rows.filter((row) => readingSet.options.includes(row.answer?.value)).length;
  return {
    attemptId: attempt.id, status: attempt.status, passage: rows[0].body, passageTitle: rows[0].title,
    answered, ...(reviewed && { status: "scored", raw: attempt.raw_score, max: attempt.max_score, unanswered: rows.length - answered, band: null }),
    items: rows.map((row) => ({
      id: row.id, stem: { prompt: row.stem.prompt, options: row.stem.options },
      savedValue: row.answer?.value ?? "",
      ...(reviewed && { correct: row.answer_key.correct, explanationFa: row.explanation_fa, explanationEn: row.explanation_en,
        evidence: row.answer_key.evidence, tipFa: row.answer_key.tipFa, tipEn: row.answer_key.tipEn }),
    })),
  };
}

async function saveChoices(tx, attempt, answers) {
  for (const { itemId, value } of answers) {
    if (!readingSet.options.includes(value) && value !== "") throw new ApiError(400,"validation_failed");
    const { rows: [item] } = await tx.query(
      `select i.answer_key from practice_set_items link join content_items i on i.id=link.item_id
       where link.set_id=$1 and link.item_id=$2 and i.status='published' and not i.is_dev_fixture`, [readingSet.id,itemId],
    );
    if (!item) throw new ApiError(400,"validation_failed");
    await tx.query(
      `insert into practice_answers (attempt_id,item_id,answer,is_correct) values ($1,$2,$3::jsonb,$4)
       on conflict (attempt_id,item_id) do update set answer=excluded.answer,is_correct=excluded.is_correct,answered_at=now()`,
      [attempt.id,itemId,JSON.stringify({value}),value ? item.answer_key.correct === value : null],
    );
  }
}

export async function saveReading(db, userId, id, answers, now, finish) {
  if (new Set(answers.map((answer) => answer.itemId)).size !== answers.length) throw new ApiError(400,"validation_failed");
  return db.transaction(async (tx) => {
    await tx.query("select id from users where id=$1 for update",[userId]);
    let attempt = await ownedReadingAttempt(tx,userId,id);
    if (attempt.status === "scored" && finish) return readingAttemptView(tx,attempt);
    if (attempt.status !== "in_progress") throw new ApiError(409,"conflict");
    await saveChoices(tx,attempt,answers);
    if (!finish) return { ok: true };

    const { rows: [counts] } = await tx.query(
      `select count(*)::int as total,count(a.id) filter(where a.is_correct is not null)::int as answered,
         count(a.id) filter(where a.is_correct)::int as correct
       from practice_set_items link join content_items i on i.id=link.item_id
       left join practice_answers a on a.item_id=i.id and a.attempt_id=$2
       where link.set_id=$1 and i.status='published' and not i.is_dev_fixture`,[readingSet.id,id],
    );
    if (!counts.answered) throw new ApiError(400,"validation_failed", {
      fa: "برای ثبت تمرین، دست‌کم به یک سؤال پاسخ بده.", en: "Answer at least one question before submitting.",
    });
    const { rows: [saved] } = await tx.query(
      `update practice_attempts set status='scored',completed_at=$2,raw_score=$3,max_score=$4
       where id=$1 returning id,status,raw_score,max_score`,[id,now,counts.correct,counts.total],
    );
    attempt = saved;
    await completeMatchedPlanTask(tx, { userId,attemptId:id,skill:"reading",setId:readingSet.id,questionTypes:[readingSet.type],now });
    return readingAttemptView(tx,attempt);
  });
}
