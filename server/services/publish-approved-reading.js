import { paragraphs, readingQuestions, readingSet } from "./approved-reading.js";

// Publication approved by Bandora’s owner on 2026-12-31. The review timestamp records this release; no reviewer account is asserted.

export async function publishApprovedReading(db) {
  return db.transaction(async (tx) => {
    await tx.query("select pg_advisory_xact_lock(740218)");
    const { rows: [before] } = await tx.query(
      `select exists(select 1 from practice_sets where id=$1) as seeded,
              (select count(*)::int from practice_sets where question_type=$2 and exam_type='both'
                and kind='skill_set' and is_free and status <> 'rejected' and not is_dev_fixture and id <> $1) as conflicts`,
      [readingSet.id, readingSet.type],
    );
    if (before.conflicts) throw new Error("The free Reading TFNG slot is already occupied");
    const approvedAt = new Date();
    const passage = paragraphs.join("\n\n");
    if (!before.seeded) {
      await tx.query(
        `insert into question_types (key, skill, name_fa, name_en, official_description)
         values ($1,'reading','درست، نادرست و ذکرنشده','True, False, Not Given','Identify whether statements agree with the passage.')
         on conflict (key) do nothing`, [readingSet.type],
      );
      await tx.query(
        `insert into content_passages (id,skill,exam_type,title,body,word_count,status,reviewed_at)
         values ($1,'reading','both',$2,$3,$4,'published',$5)`,
        [readingSet.passageId, readingSet.titleEn, passage, passage.split(/\s+/u).length, approvedAt],
      );
      await tx.query(
        `insert into practice_sets (id,skill,kind,exam_type,question_type,title_fa,title_en,is_free,est_minutes,status,reviewed_at)
         values ($1,'reading','skill_set','both',$2,$3,$4,true,$5,'published',$6)`,
        [readingSet.id, readingSet.type, readingSet.titleFa, readingSet.titleEn, readingSet.minutes, approvedAt],
      );
      for (const [sort, item] of readingQuestions.entries()) {
        await tx.query(
          `insert into content_items (id,skill,exam_type,question_type,stem,answer_key,explanation_fa,explanation_en,passage_id,status,is_free,source,reviewed_at)
           values ($1,'reading','both',$2,$3::jsonb,$4::jsonb,$5,$6,$7,'published',true,'human',$8)`,
          [item.id, readingSet.type, JSON.stringify({ prompt: item.prompt, options: readingSet.options }),
            JSON.stringify({ correct: item.correct, evidence: item.evidence, tipFa: item.tipFa, tipEn: item.tipEn }),
            item.explanationFa, item.explanationEn, readingSet.passageId, approvedAt],
        );
        await tx.query("insert into practice_set_items (set_id,item_id,sort) values ($1,$2,$3)", [readingSet.id,item.id,sort]);
      }
    }
    const { rows } = await tx.query(
      `select i.id,i.stem,i.answer_key,i.explanation_fa,i.explanation_en
       from practice_sets s join practice_set_items x on x.set_id=s.id
       join content_items i on i.id=x.item_id join content_passages p on p.id=i.passage_id
       where s.id=$1 and s.status='published' and s.is_free and not s.is_dev_fixture
       and s.exam_type='both' and s.est_minutes=$2 and s.question_type=$3
       and i.status='published' and not i.is_dev_fixture and p.id=$4
       and p.status='published' and not p.is_dev_fixture and p.body=$5 order by x.sort`,
      [readingSet.id, readingSet.minutes, readingSet.type, readingSet.passageId, passage],
    );
    if (rows.length !== readingQuestions.length || rows.some((row, index) => {
      const item = readingQuestions[index];
      return row.id !== item.id || row.stem.prompt !== item.prompt || JSON.stringify(row.stem.options) !== JSON.stringify(readingSet.options)
        || row.answer_key.tipFa !== item.tipFa || row.answer_key.tipEn !== item.tipEn || row.answer_key.correct !== item.correct
        || row.answer_key.evidence !== item.evidence || row.explanation_fa !== item.explanationFa || row.explanation_en !== item.explanationEn;
    })) throw new Error("Published content differs from the approved set");
    return { inserted: !before.seeded, publishedSets: 1, linkedQuestions: rows.length };
  });
}

/** Emergency release rollback. Keep the passage, questions and every learner attempt. */
export async function withdrawApprovedReading(db) {
  return db.transaction(async (tx) => {
    await tx.query("select pg_advisory_xact_lock(740218)");
    const { rows } = await tx.query(
      `update practice_sets set status='draft' where id=$1 and question_type=$2
       and title_en=$3 and status='published' and not is_dev_fixture returning id`,
      [readingSet.id,readingSet.type,readingSet.titleEn],
    );
    return { withdrawn: rows.length === 1 };
  });
}
