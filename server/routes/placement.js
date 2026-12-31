import { academicWriting, answeredSql, familiarizationSql, legacyAcademicWriting, placementAnswerCountSql, scoredSpeakingSql, validPlacementSql } from "../services/learning-evidence.js";
// Placement runner. Only published versions and items. Writing/speaking do not use the monthly quota.
import express from "express";
import { ApiError } from "../core/errors.js";
import { parseBody, v } from "../core/validate.js";
import { scoreCriteria } from "../avalai.js";
import { daysBetween, tehranDay } from "../core/tehran-time.js";
import { ensureBandTables, lookupBand, scaleRaw } from "../services/band-tables.js";
import { publicItem } from "../services/content-bank.js";
import { activeStudyPlan, confirmStudyPlan, eligiblePlanSets, loadPlanPreview, planSettings } from "../services/study-plan.js";
import { loadProgress, progressSkills } from "../services/progress.js";
import { overallBand } from "./mocks.js";
import { wrap } from "./util.js";

const SKILLS = ["listening", "reading", "writing", "speaking"];
const answerSchema = v.object({ itemId: v.string({ min: 36, max: 36 }), value: v.string({ min: 0, max: 8000 }) });
const modeSchema = v.object({ mode: v.oneOf(["quick", "full"]) });

/** Bandora placement clocks in seconds. Not official IELTS timings. */
export const PLACEMENT_LIMITS_SEC = {
  quick: { listening: 5 * 60, reading: 6 * 60, writing: 5 * 60, speaking: 4 * 60 },
  full: { listening: 12 * 60, reading: 16 * 60, writing: 15 * 60, speaking: 12 * 60 },
};

function limitFor(mode, skill, sectionSec) {
  const table = PLACEMENT_LIMITS_SEC[mode];
  return table?.[skill] ?? sectionSec;
}

/** Original catalogue used only when that exam type has no published placement. */
async function ensureOriginalPlacement(db, examType) {
  const existing = await db.query(
    `select id from placement_versions
     where exam_type = $1 and status = 'published' and not is_dev_fixture limit 1`,
    [examType],
  );
  if (existing.rows[0]) return;
  await db.query(
    `insert into question_types (key, skill, name_fa, name_en, official_description) values
       ('placement_note', 'listening', 'یادداشت', 'Note', 'Bandora placement note.'),
       ('placement_tfng', 'reading', 'درست یا نادرست', 'True or false', 'Bandora placement statement.'),
       ('placement_write', 'writing', 'نوشتن', 'Writing', 'Bandora placement writing task.'),
       ('placement_cue', 'speaking', 'کارت موضوع', 'Cue', 'Bandora placement speaking cue.')
     on conflict (key) do nothing`,
  );
  const writingPrompt = examType === "general"
    ? "Write a letter to your building manager about a stair light that has been out since Monday. Say what you need them to do."
    : academicWriting;
  const passage = "The north courtyard garden opened last spring. Residents water it on Fridays. The benches are free, but ball games are not allowed.";
  const script = "Neda works at a small city library. She tells a visitor that the quiet room closes at seven, and that laptops are welcome after three.";
  const tfng = ["True", "False", "Not Given"];
  const skills = [
    ["listening", "placement_note", null, [{
      stem: {
        prompt: "When does the quiet room close?",
        promptEn: "When does the quiet room close?",
        script,
        options: ["at three", "at seven", "at nine"],
      },
      answerKey: { correct: "at seven" },
    }]],
    ["reading", "placement_tfng", null, [
      {
        stem: {
          prompt: "Ball games are allowed in the garden.",
          promptEn: "Ball games are allowed in the garden.",
          passage,
          options: tfng,
        },
        answerKey: { correct: "False" },
      },
      {
        stem: {
          prompt: "The garden has a pond.",
          promptEn: "The garden has a pond.",
          passage,
          options: tfng,
        },
        answerKey: { correct: "Not Given" },
      },
    ]],
    ["writing", "placement_write", 1, [{ stem: { prompt: writingPrompt, promptEn: writingPrompt }, answerKey: null }]],
    ["speaking", "placement_cue", 2, [{
      stem: {
        prompt: "Describe a quiet place in your neighbourhood where you study.",
        promptEn: "Describe a quiet place in your neighbourhood where you study.",
        cue: "Say where it is, when you go there, and why you like it.",
      },
      answerKey: null,
    }]],
  ];
  const version = await db.query(
    `insert into placement_versions (exam_type, version_no, status, reviewed_at)
     values ($1, (select coalesce(max(version_no), 0) + 1 from placement_versions where exam_type = $1), 'published', now())
     returning id`,
    [examType],
  );
  let sort = 0;
  for (const [skill, questionType, partNo, items] of skills) {
    const section = await db.query(
      `insert into placement_sections (version_id, skill, time_limit_sec, sort)
       values ($1, $2, $3, $4) returning id`,
      [version.rows[0].id, skill, PLACEMENT_LIMITS_SEC.full[skill], sort],
    );
    sort += 1;
    for (const [itemSort, item] of items.entries()) {
      const saved = await db.query(
        `insert into content_items (skill, exam_type, question_type, part_no, stem, answer_key, status, is_free, reviewed_at)
         values ($1, $2, $3, $4, $5::jsonb, $6::jsonb, 'published', true, now()) returning id`,
        [skill, examType, questionType, partNo, JSON.stringify(item.stem), item.answerKey ? JSON.stringify(item.answerKey) : null],
      );
      await db.query(
        "insert into placement_section_items (section_id, item_id, sort) values ($1, $2, $3)",
        [section.rows[0].id, saved.rows[0].id, itemSort],
      );
    }
  }
}

function learnerItem(row, reveal) {
  const item = publicItem(row);
  if (!reveal) return item;
  return { ...item, answerKey: row.answer_key, correct: row.is_correct };
}

/** @param {ReturnType<import("../auth/context.js").createAuthContext>} ctx */
export function placementRoutes(ctx, { score = scoreCriteria } = {}) {
  const router = express.Router();
  const auth = ctx.requireUser();

  async function publishedVersion(examType) {
    const { rows } = await ctx.db.query(
      `select v.id, v.exam_type, ${familiarizationSql("v.id")} as familiarization from placement_versions v
       where status = 'published' and not is_dev_fixture and exam_type = $1
       order by familiarization, version_no desc limit 1`,
      [examType],
    );
    return rows[0] ?? null;
  }

  async function loadAttempt(userId, id) {
    const { rows } = await ctx.db.query(
      `select a.*, v.exam_type, ${familiarizationSql("v.id")} as familiarization,
              (${validPlacementSql("a")}) as has_valid_placement from placement_attempts a
       join placement_versions v on v.id = a.version_id
       where a.id = $1 and a.user_id = $2 and v.status = 'published'`,
      [id, userId],
    );
    return rows[0] ?? null;
  }

  router.get(
    "/placement/current",
    auth,
    wrap(async (req, res) => {
      const { rows } = await ctx.db.query(
        `select a.id, a.status, ${familiarizationSql("a.version_id")} as familiarization from placement_attempts a
         where a.user_id = $1 and a.status = 'in_progress' limit 1`,
        [req.user.id],
      );
      const { rows: [profile] } = await ctx.db.query("select exam_type from learner_profiles where user_id=$1", [req.user.id]);
      const version = profile?.exam_type ? await publishedVersion(profile.exam_type) : null;
      res.json({ attempt: rows[0] ?? null, availability: version ? version.familiarization ? "familiarization" : "placement" : "unavailable" });
    }),
  );

  router.post(
    "/placement/attempts",
    ctx.originGuard,
    auth,
    wrap(async (req, res) => {
      const profile = await ctx.db.query(
        "select exam_type, placement_mode from learner_profiles where user_id = $1",
        [req.user.id],
      );
      const examType = profile.rows[0]?.exam_type;
      if (!examType) throw new ApiError(409, "conflict", { fa: "اول آنبوردینگ را تمام کن.", en: "Finish onboarding first." });
      const requested = req.body && typeof req.body.mode === "string" ? parseBody(modeSchema, { mode: req.body.mode }).mode : null;
      const mode = requested ?? profile.rows[0]?.placement_mode ?? null;
      if (process.env.NODE_ENV === "test") await ctx.db.transaction(async (tx) => {
        await tx.query("select pg_advisory_xact_lock(740219)");
        await ensureOriginalPlacement(tx, examType);
      });
      const version = await publishedVersion(examType);
      if (!version) {
        throw new ApiError(404, "not_found", {
          fa: "تعیین سطح منتشرشده‌ای وجود ندارد.",
          en: "No published placement is available.",
        });
      }
      const open = await ctx.db.query(
        "select id from placement_attempts where user_id = $1 and status = 'in_progress'",
        [req.user.id],
      );
      if (open.rows[0]) {
        res.json({ attemptId: open.rows[0].id, resumed: true });
        return;
      }
      const created = await ctx.db.transaction(async (tx) => {
        const attempt = await tx.query(
          `insert into placement_attempts (user_id, version_id, placement_mode) values ($1, $2, $3) returning id`,
          [req.user.id, version.id, mode],
        );
        const sections = await tx.query(
          "select skill from placement_sections where version_id = $1",
          [version.id],
        );
        for (const section of sections.rows) {
          await tx.query(
            "insert into placement_skill_attempts (attempt_id, skill) values ($1, $2)",
            [attempt.rows[0].id, section.skill],
          );
        }
        return attempt.rows[0].id;
      });
      res.status(201).json({ attemptId: created, resumed: false });
    }),
  );

  router.get(
    "/placement/attempts/:id",
    auth,
    wrap(async (req, res) => {
      const attempt = await loadAttempt(req.user.id, req.params.id);
      if (!attempt) throw new ApiError(404, "not_found");
      const skills = await ctx.db.query(
        `select sa.skill, sa.status, sa.band, sa.raw_score, sa.max_score, sa.audio_started_at, sa.deadline_at, s.time_limit_sec,
                ${placementAnswerCountSql("sa","a")} as answer_count
         from placement_skill_attempts sa join placement_attempts a on a.id=sa.attempt_id
         join placement_sections s on s.version_id = $2 and s.skill = sa.skill
         where sa.attempt_id = $1 order by s.sort`,
        [attempt.id, attempt.version_id],
      );
      res.json({
        id: attempt.id,
        status: attempt.status,
        mode: attempt.placement_mode ?? null,
        familiarization: attempt.familiarization,
        overallBand: attempt.has_valid_placement ? attempt.overall_band : null,
        label: attempt.has_valid_placement ? "estimate, not an official IELTS score" : null,
        skills: skills.rows.map((row) => ({
          skill: row.skill,
          status: row.status,
          band: null,
          rawScore: !attempt.familiarization && row.answer_count > 0 ? row.raw_score : null,
          maxScore: !attempt.familiarization && row.answer_count > 0 ? row.max_score : null,
          timeLimitSec: limitFor(attempt.placement_mode, row.skill, row.time_limit_sec),
          deadlineAt: row.deadline_at,
          audioStarted: Boolean(row.audio_started_at),
        })),
      });
    }),
  );

  router.get(
    "/placement/attempts/:id/skills/:skill",
    auth,
    wrap(async (req, res) => {
      if (!SKILLS.includes(req.params.skill)) throw new ApiError(404, "not_found");
      const attempt = await loadAttempt(req.user.id, req.params.id);
      if (!attempt) throw new ApiError(404, "not_found");
      const skill = await ctx.db.query(
        "select id, status, audio_started_at from placement_skill_attempts where attempt_id = $1 and skill = $2",
        [attempt.id, req.params.skill],
      );
      const row = skill.rows[0];
      if (!row || row.status === "not_started") {
        throw new ApiError(409, "conflict", { fa: "اول این مهارت را شروع کن.", en: "Start this skill first." });
      }
      const items = await ctx.db.query(
        `select i.id, i.skill, i.exam_type, i.question_type, i.part_no, i.stem, i.is_free, i.audio_id, i.passage_id,
                i.answer_key, a.answer, a.is_correct, passage.body as published_passage
         from placement_section_items psi
         join placement_sections s on s.id = psi.section_id
         join content_items i on i.id = psi.item_id
         left join content_passages passage on passage.id = i.passage_id and passage.skill = 'reading'
           and passage.exam_type in ($4, 'both') and passage.status = 'published' and not passage.is_dev_fixture
         left join placement_answers a on a.skill_attempt_id = $2 and a.item_id = i.id
         where s.version_id = $1 and s.skill = $3 and i.status = 'published' and not i.is_dev_fixture
         order by psi.sort`,
        [attempt.version_id, row.id, req.params.skill, attempt.exam_type],
      );
      const reveal = row.status === "completed";
      res.json({
        items: items.rows.map((item) => {
          const shown = learnerItem(item, reveal);
          if (item.skill === "reading" && item.published_passage) shown.stem = { ...shown.stem, passage: item.published_passage };
          if (attempt.familiarization && item.skill === "writing" && [legacyAcademicWriting, academicWriting].includes(item.stem.prompt)) {
            shown.stem = { ...shown.stem, prompt: academicWriting, promptEn: academicWriting, libraryTable: true };
          }
          shown.savedValue = item.answer?.value ?? "";
          if (req.params.skill === "listening" && row.audio_started_at) shown.audioId = null;
          return shown;
        }),
      });
    }),
  );

  router.post(
    "/placement/attempts/:id/skills/:skill/start",
    ctx.originGuard,
    auth,
    wrap(async (req, res) => {
      const attempt = await loadAttempt(req.user.id, req.params.id);
      if (!attempt || attempt.status !== "in_progress") throw new ApiError(404, "not_found");
      const section = await ctx.db.query(
        "select time_limit_sec from placement_sections where version_id = $1 and skill = $2",
        [attempt.version_id, req.params.skill],
      );
      if (!section.rows[0]) throw new ApiError(404, "not_found");
      const at = ctx.now();
      const seconds = limitFor(attempt.placement_mode, req.params.skill, section.rows[0].time_limit_sec);
      const deadline = new Date(at.getTime() + seconds * 1000);
      const { rows } = await ctx.db.query(
        `update placement_skill_attempts
         set status = 'in_progress', started_at = coalesce(started_at, $3), deadline_at = coalesce(deadline_at, $4)
         where attempt_id = $1 and skill = $2 and status in ('not_started', 'in_progress')
         returning id, deadline_at`,
        [attempt.id, req.params.skill, at, deadline],
      );
      if (!rows[0]) throw new ApiError(409, "conflict");
      res.json({ deadlineAt: rows[0].deadline_at });
    }),
  );

  router.post(
    "/placement/attempts/:id/listening/audio",
    ctx.originGuard,
    auth,
    wrap(async (req, res) => {
      const attempt = await loadAttempt(req.user.id, req.params.id);
      if (!attempt) throw new ApiError(404, "not_found");
      const { rows } = await ctx.db.query(
        `update placement_skill_attempts set audio_started_at = $2
         where attempt_id = $1 and skill = 'listening' and status = 'in_progress'
           and audio_started_at is null returning audio_started_at`,
        [attempt.id, ctx.now()],
      );
      const saved = rows[0] ?? (await ctx.db.query(
        "select audio_started_at from placement_skill_attempts where attempt_id = $1 and skill = 'listening'",
        [attempt.id],
      )).rows[0];
      if (!saved?.audio_started_at) throw new ApiError(409, "conflict");
      res.json({ started: true, at: saved.audio_started_at, firstPlay: rows.length === 1 });
    }),
  );

  router.put(
    "/placement/attempts/:id/skills/:skill/answers",
    ctx.originGuard,
    auth,
    wrap(async (req, res) => {
      const body = parseBody(answerSchema, req.body);
      const attempt = await loadAttempt(req.user.id, req.params.id);
      if (!attempt) throw new ApiError(404, "not_found");
      const skill = await ctx.db.query(
        "select id, status from placement_skill_attempts where attempt_id = $1 and skill = $2",
        [attempt.id, req.params.skill],
      );
      if (skill.rows[0]?.status !== "in_progress") throw new ApiError(409, "conflict");
      const member = await ctx.db.query(
        `select 1 from placement_sections section join placement_section_items link on link.section_id=section.id
          join content_items item on item.id=link.item_id and item.status='published' and not item.is_dev_fixture
          where section.version_id=$1 and section.skill=$2 and link.item_id=$3`,
        [attempt.version_id, req.params.skill, body.itemId],
      );
      if (!member.rows.length) throw new ApiError(400,"validation_failed");
      await ctx.db.query(
        `insert into placement_answers (skill_attempt_id, item_id, answer)
         values ($1, $2, $3::jsonb)
         on conflict (skill_attempt_id, item_id) do update set answer = excluded.answer, answered_at = now()`,
        [skill.rows[0].id, body.itemId, JSON.stringify({ value: body.value })],
      );
      res.json({ ok: true });
    }),
  );

  router.post(
    "/placement/attempts/:id/skills/:skill/complete",
    ctx.originGuard,
    auth,
    wrap(async (req, res) => {
      const attempt = await loadAttempt(req.user.id, req.params.id);
      if (!attempt) throw new ApiError(404, "not_found");
      const skillRow = await ctx.db.query(
        "select id, status from placement_skill_attempts where attempt_id = $1 and skill = $2",
        [attempt.id, req.params.skill],
      );
      if (skillRow.rows[0]?.status !== "in_progress") throw new ApiError(409, "conflict");
      const answers = await ctx.db.query(
        `select a.id, a.answer, i.answer_key, i.stem, i.skill, i.part_no
         from placement_answers a join content_items i on i.id = a.item_id
         join placement_section_items link on link.item_id=i.id
         join placement_sections section on section.id=link.section_id and section.version_id=$2 and section.skill=$3
         where a.skill_attempt_id = $1 and not i.is_dev_fixture and ${answeredSql("a","i")}
         and ($3<>'listening' or i.audio_id is not null)`,
        [skillRow.rows[0].id, attempt.version_id, req.params.skill],
      );
      let band = null;
      let raw = null;
      let max = null;
      if (!attempt.familiarization && answers.rows.length && (req.params.skill === "listening" || req.params.skill === "reading")) {
        await ensureBandTables(ctx.db);
        // The paper is every published item of the section; an unanswered item counts as wrong.
        // (Counting only saved answers gave max_score = 0 when nothing was saved, which the
        // placement_skill_attempts_scores_valid check rejects, so the skill could never finish.)
        const paper = await ctx.db.query(
          `select count(*)::int as n
           from placement_section_items psi
           join placement_sections s on s.id = psi.section_id
           join content_items i on i.id = psi.item_id
           where s.version_id = $1 and s.skill = $2 and i.status = 'published' and not i.is_dev_fixture`,
          [attempt.version_id, req.params.skill],
        );
        let correctCount = 0;
        for (const answer of answers.rows) {
          const expected = String(answer.answer_key?.correct ?? "").trim().toLowerCase();
          const given = String(answer.answer?.value ?? "").trim().toLowerCase();
          const correct = expected !== "" && expected === given;
          if (correct) correctCount += 1;
          await ctx.db.query("update placement_answers set is_correct = $2 where id = $1", [answer.id, correct]);
        }
        const total = Math.max(Number(paper.rows[0]?.n ?? 0), answers.rows.length);
        if (total > 0) {
          max = total;
          raw = Math.min(correctCount, total);
          band = await lookupBand(ctx.db, req.params.skill, scaleRaw(raw, max));
        }
      } else if (!attempt.familiarization && req.params.skill === "writing" && answers.rows.length) {
        const answer = answers.rows[0];
        let scored = null;
        try {
          scored = await score({
            skill: req.params.skill,
            prompt: answer?.stem?.prompt ?? "",
            answer: answer?.answer?.value ?? "",
            partNo: answer?.part_no ?? null,
          });
        } catch (error) {
          if (error?.code !== "missing_ai") throw error;
          scored = null;
        }
        band = scored?.band ?? null;
      }
      await ctx.db.query(
        `update placement_skill_attempts
         set status = 'completed', completed_at = $2, raw_score = $3, max_score = $4, band = $5
         where id = $1`,
        [skillRow.rows[0].id, ctx.now(), raw, max, band],
      );
      const pending = await ctx.db.query(
        "select 1 from placement_skill_attempts where attempt_id = $1 and status <> 'completed'",
        [attempt.id],
      );
      if (pending.rows.length === 0) {
        const bands = await ctx.db.query(
          "select band from placement_skill_attempts where attempt_id = $1",
          [attempt.id],
        );
        const values = bands.rows.map((row) => (row.band == null ? null : Number(row.band)));
        const overall = overallBand(values);
        await ctx.db.query(
          "update placement_attempts set status = 'completed', completed_at = $2, overall_band = $3 where id = $1",
          [attempt.id, ctx.now(), overall],
        );
      }
      res.json({ band, estimate: true, official: false });
    }),
  );

  const SKILL_ORDER = ["listening", "reading", "writing", "speaking"];

  async function latestResult(userId, now, compatible = false, db = ctx.db) {
    const attempt = await db.query(
      `select a.id, a.completed_at, ${familiarizationSql("a.version_id")} as familiarization from placement_attempts a
       where a.user_id = $1 and a.status = 'completed'
       and (not $2::boolean or exists (select 1 from placement_versions v join learner_profiles lp on lp.exam_type = v.exam_type where v.id = a.version_id and lp.user_id = a.user_id))
       order by a.completed_at desc, a.id desc limit 1`,
      [userId, compatible],
    );
    if (!attempt.rows[0]) return null;
    const skills = await db.query(
      "select skill, band from placement_skill_attempts where attempt_id = $1",
      [attempt.rows[0].id],
    );
    const bySkill = new Map(skills.rows.map((row) => [row.skill, row.band == null ? null : Number(row.band)]));
    const ordered = SKILL_ORDER.map((skill) => ({ skill, band: bySkill.has(skill) ? bySkill.get(skill) : null }));
    const overall = overallBand(ordered.map((row) => row.band));
    const known = ordered.filter((row) => row.band != null).map((row) => row.band);
    const top = known.length ? Math.max(...known) : null;
    const low = known.length ? Math.min(...known) : null;
    const profile = await db.query(
      `select target_band, to_char(exam_date, 'YYYY-MM-DD') as exam_date, exam_date_precision
       from learner_profiles where user_id = $1`,
      [userId],
    );
    const row = profile.rows[0] ?? {};
    const target = row.target_band == null ? null : Number(row.target_band);
    const dated = row.exam_date_precision === "exact" && row.exam_date ? row.exam_date : null;
    return {
      attemptId: attempt.rows[0].id,
      ...(compatible ? { completedAt: attempt.rows[0].completed_at } : {}),
      estimate: true,
      familiarization: attempt.rows[0].familiarization,
      official: false,
      overall,
      target,
      gap: overall == null || target == null ? null : Math.round((target - overall) * 2) / 2,
      examDate: dated,
      daysLeft: dated ? daysBetween(tehranDay(now), dated) : null,
      skills: ordered.map((item) => ({
        ...item,
        note: item.band == null ? "missing" : top !== low && item.band === top ? "strength" : top !== low && item.band === low ? "weak" : "steady",
      })),
    };
  }

  // Shared evidence projection for the report and compatible plan source.
  async function reportView(result, userId, db = ctx.db) {
    const { rows } = await db.query(
      `select s.skill, s.raw_score, s.max_score,
              ${placementAnswerCountSql("s","attempt")} as answer_count,
              ${scoredSpeakingSql("s","attempt")} as has_scored_recording
       from placement_skill_attempts s join placement_attempts attempt on attempt.id=s.attempt_id
       where s.attempt_id=$1 and attempt.user_id=$2 and s.status='completed'`,
      [result.attemptId, userId],
    );
    const evidence = new Map(rows.map((row) => [row.skill, row]));
    const skills = result.skills.map((skill) => {
      const row = evidence.get(skill.skill);
      const objective = skill.skill === "listening" || skill.skill === "reading";
      const shown = !result.familiarization && skill.band != null && Boolean(
        skill.skill === "writing" ? row?.answer_count > 0 : skill.skill === "speaking" && row?.has_scored_recording,
      );
      const showRaw = !result.familiarization && objective && row?.answer_count > 0;
      return {
        ...skill,
        answered: result.familiarization ? null : row?.answer_count ?? 0,
        unanswered: showRaw && row.max_score != null ? Math.max(0, row.max_score - row.answer_count) : null,
        band: shown ? skill.band : null,
        bandEstimate: shown ? "shown" : "unavailable",
        note: shown ? skill.note : "missing",
        rawScore: showRaw && row.raw_score != null ? Number(row.raw_score) : null,
        maxScore: showRaw && row.max_score != null ? Number(row.max_score) : null,
      };
    });
    const full = skills.length === SKILL_ORDER.length && skills.every((skill) => skill.bandEstimate === "shown");
    return { ...result, overall: full ? result.overall : null, gap: full ? result.gap : null, skills };
  }

  router.get(
    "/placement/result",
    auth,
    wrap(async (req, res) => {
      const result = await latestResult(req.user.id, ctx.now(), req.query.view === "report");
      if (!result) throw new ApiError(404, "not_found");
      res.json(await reportView(result, req.user.id));
    }),
  );

  router.get("/progress", auth, wrap(async (req, res) => {
    const { period, skill, page } = req.query;
    if ((period !== undefined && !["7", "30", "all"].includes(period)) ||
        (skill !== undefined && !progressSkills.includes(skill)) ||
        (page !== undefined && (typeof page !== "string" || !/^\d{1,3}$/.test(page)))) {
      throw new ApiError(400, "validation_failed");
    }
    const now = ctx.now();
    const result = await latestResult(req.user.id, now, true);
    const assessment = result ? await reportView(result, req.user.id) : null;
    res.set("Cache-Control", "private, no-store").json(await loadProgress(ctx.db, {
      userId: req.user.id, now, assessment, period: period ?? "7", skill, page: Number(page ?? 0),
    }));
  }));

  async function planEvidence(db, userId, now) {
    const result = await latestResult(userId, now, true, db);
    if (!result) return null;
    const evidence = await reportView(result, userId, db);
    if (result.familiarization) return null;
    const { rows } = await db.query(
      `select distinct i.question_type from placement_skill_attempts a
       join placement_attempts p on p.id = a.attempt_id
       join placement_answers ans on ans.skill_attempt_id = a.id
       join placement_section_items si on si.item_id = ans.item_id
       join placement_sections ps on ps.id = si.section_id and ps.version_id = p.version_id and ps.skill = a.skill
       join content_items i on i.id = ans.item_id
       where a.attempt_id = $1 and a.skill = 'reading' and a.status = 'completed'
         and ans.is_correct = false and btrim(coalesce(ans.answer ->> 'value', '')) <> ''
         and i.status = 'published' and not i.is_dev_fixture`,
      [result.attemptId],
    );
    return { ...evidence, missedReadingTypes: rows.map((row) => row.question_type) };
  }

  const preferencesSchema = {
    dailyMinutes: v.integer({ min: planSettings.minutes[0], max: planSettings.minutes[1] }),
    studyDays: v.array(v.integer({ min: 0, max: 6 }), { min: 1, max: 7, unique: true }),
  };

  router.get("/placement/plan/preview", auth, wrap(async (req, res) => {
    const userId = req.user.id;
    const now = ctx.now();
    const preferences = req.query.minutes === undefined && req.query.days === undefined ? undefined : parseBody(v.object(preferencesSchema), {
      dailyMinutes: typeof req.query.minutes === "string" && /^\d{1,3}$/.test(req.query.minutes) ? Number(req.query.minutes) : null,
      studyDays: typeof req.query.days === "string" && /^[0-6](,[0-6]){0,6}$/.test(req.query.days) ? req.query.days.split(",").map(Number) : null,
    });
    const current = await activeStudyPlan(ctx.db, userId);
    const evidence = await planEvidence(ctx.db, userId, now);
    res.set("Cache-Control", "no-store").json(await loadPlanPreview(ctx.db, { userId, now, preferences, evidence, current }));
  }));

  router.post("/placement/plan", ctx.originGuard, auth, wrap(async (req, res) => {
    const preferences = parseBody(v.object({ ...preferencesSchema, version: v.string({ pattern: /^[a-f0-9]{64}$/ }) }), req.body);
    const userId = req.user.id;
    const saved = await ctx.db.transaction(async (tx) => {
      await tx.query("select id from users where id = $1 for update", [userId]);
      const now = ctx.now();
      const current = await activeStudyPlan(tx, userId);
      if (current?.inputs.confirmation === preferences.version) return { id: current.id, replay: true };
      const evidence = await planEvidence(tx, userId, now);
      const preview = await loadPlanPreview(tx, { userId, now, preferences, evidence, current });
      if (preview.version !== preferences.version || preview.scheduledMinutes === 0) throw new ApiError(409, "conflict");
      const id = await confirmStudyPlan(tx, { userId, now, current, preview });
      return { id, replay: false };
    });
    res.status(saved.replay ? 200 : 201).json({ id: saved.id });
  }));

  router.get(
    "/plan",
    auth,
    wrap(async (req, res) => {
      const { rows } = await ctx.db.query(
        `select p.id, p.inputs, to_char(p.week_start, 'YYYY-MM-DD') as week_start, p.updated_at, lp.target_band, lp.exam_type, lp.daily_minutes from study_plans p left join learner_profiles lp on lp.user_id = p.user_id where p.user_id = $1 and p.status = 'active' order by p.week_start desc limit 1`,
        [req.user.id],
      );
      if (!rows[0]) return res.json({ plan: null });
      const { rows: tasks } = await ctx.db.query(
        `select t.id, to_char(t.day, 'YYYY-MM-DD') as day, t.title_fa as "titleFa", t.title_en as "titleEn",
          t.skill, t.minutes, t.status, t.sort, t.kind, t.why_fa as "whyFa", t.why_en as "whyEn",
          t.done_at as "completedAt",
          case when t.ref_type = 'practice_set' then t.ref_id end as "setId",
          case when a.id is not null then json_build_object('status', a.status, 'rawScore', a.raw_score, 'maxScore', a.max_score) else null end as "practiceResult"
         from plan_tasks t
         left join practice_attempts a on a.id = t.done_attempt_id and a.user_id = $2 and t.status = 'done' and a.completed_at is not null
         where t.plan_id = $1 and (t.status <> 'skipped' or not $3::boolean) order by t.day, t.sort, t.id`,
        [rows[0].id, req.user.id, Boolean(rows[0].inputs.confirmation)],
      );

      const latest = rows[0].inputs.schedule ? await latestResult(req.user.id, ctx.now(), true) : null;
      const newerPlacement = Boolean(latest && latest.attemptId !== rows[0].inputs.sourceId && new Date(latest.completedAt) > new Date(rows[0].updated_at));
      if (tasks.some((task) => task.status === "pending" && task.setId)) {
        const open = await eligiblePlanSets(ctx.db, req.user.id, ctx.now(), rows[0].exam_type);
        const ids = new Set(open.map((set) => set.id));
        for (const task of tasks) if (task.status === "pending" && task.setId) task.unavailable = !ids.has(task.setId);
      }
      res.json({ plan: { id: rows[0].id, ...rows[0].inputs, today: tehranDay(ctx.now()), weekStart: rows[0].week_start, targetBand: rows[0].target_band == null ? null : Number(rows[0].target_band), dailyMinutes: rows[0].inputs.dailyMinutes ?? rows[0].daily_minutes, newerPlacement, tasks } });
    }),
  );

  return router;
}
