import { createHash } from "node:crypto";
import { PILOT_CURRICULUM, PILOT_STATION, speakingDraft } from "./speaking-draft.js";

const KEY = /^[a-z][a-z0-9_.-]{1,95}$/;
const HASH = /^[a-f0-9]{64}$/;
const SKILLS = ["speaking", "listening", "reading", "writing", "grammar", "vocabulary"];
const EXAMS = ["academic", "general"];
const KINDS = ["choice", "guided", "recording", "review", "reflection", "transfer"];
const text = (value) => typeof value === "string" && value.trim().length > 0;
const bilingual = (value) => text(value?.fa) && text(value?.en);
const positiveInt = (value) => Number.isInteger(value) && value > 0;
const band = (value) => Number.isFinite(value) && value >= 0 && value <= 9 && Number.isInteger(value * 2);

function index(items, label) {
  if (!Array.isArray(items)) throw new Error(`Invalid curriculum ${label}`);
  const found = new Map();
  for (const item of items) {
    if (typeof item?.id !== "string" || !KEY.test(item.id) || found.has(item.id)) {
      throw new Error(`Duplicate or invalid curriculum ${label} identifier`);
    }
    found.set(item.id, item);
  }
  return found;
}

function validateOptions(item, hasAnswer) {
  const options = index(item.options, "option");
  if (options.size < 2 || [...options.values()].some((option) => !bilingual(option.label)) ||
      (hasAnswer && !options.has(item.correctOptionId))) throw new Error("Invalid curriculum answer key or options");
}

/** Validate an immutable LessonContentV1 payload. Draft audio can have pending metadata. */
export function validateLessonContent(content, { published = false } = {}) {
  if (content?.schemaVersion !== 1 || typeof content.lessonKey !== "string" || !KEY.test(content.lessonKey) ||
      !positiveInt(content.contentVersion) || !positiveInt(content.rubricVersion) ||
      !positiveInt(content.completionPolicyVersion) || !SKILLS.includes(content.skill) ||
      !Array.isArray(content.examTypes) || !content.examTypes.length || new Set(content.examTypes).size !== content.examTypes.length ||
      !content.examTypes.every((exam) => EXAMS.includes(exam)) ||
      !Array.isArray(content.locales) || [...content.locales].sort().join(",") !== "en,fa" ||
      !bilingual(content.title) || !bilingual(content.instruction) ||
      !Array.isArray(content.objectives) || !content.objectives.length || !content.objectives.every(bilingual)) {
    throw new Error("Invalid LessonContentV1 metadata");
  }
  const range = content.instructionalBandRange;
  const time = content.durationMinutes;
  if (!band(range?.min) || !band(range?.max) || range.min > range.max ||
      !positiveInt(time?.min) || !positiveInt(time?.max) || time.min > time.max ||
      (content.skill === "speaking" && ![1, 2, 3].includes(content.ieltsPart))) throw new Error("Invalid lesson range, duration or part");

  const assets = index(content.assets, "asset");
  const questions = index(content.questions, "question");
  const activities = index(content.activities, "activity");
  const steps = index(content.steps, "step");
  const actions = index(content.actions, "action");
  if (!steps.size || !activities.size || !actions.size ||
      [...actions.values()].some((action) => !bilingual(action.label))) throw new Error("Missing lesson steps, activities or actions");
  for (const asset of assets.values()) {
    if (asset.kind !== "audio" || !bilingual(asset.transcript) ||
        (asset.checksum !== null && (typeof asset.checksum !== "string" || !HASH.test(asset.checksum))) ||
        (asset.mime !== null && (typeof asset.mime !== "string" || !/^audio\/[a-z0-9.+-]+$/i.test(asset.mime))) ||
        (published && (!asset.checksum || !asset.mime))) throw new Error("Missing or invalid curriculum audio asset metadata");
  }
  if ([...questions.values()].some((question) => !bilingual(question.prompt))) throw new Error("Invalid lesson question");
  const used = new Set();
  for (const step of steps.values()) {
    if (!Array.isArray(step.activities) || !step.activities.length) throw new Error("Empty lesson step");
    for (const id of step.activities) {
      if (!activities.has(id) || used.has(id)) throw new Error("Invalid lesson activity reference");
      used.add(id);
    }
  }
  if (used.size !== activities.size) throw new Error("Activity must belong to a lesson step");
  for (const item of activities.values()) {
    if (!KINDS.includes(item.kind) || !bilingual(item.prompt) || typeof item.required !== "boolean" ||
        (item.assetIds && (!Array.isArray(item.assetIds) || item.assetIds.some((id) => !assets.has(id)))) ||
        (["recording", "transfer"].includes(item.kind) && !questions.has(item.questionId))) throw new Error("Invalid lesson activity");
    if (item.kind === "choice") {
      validateOptions(item, true);
      if (!bilingual(item.feedback)) throw new Error("Missing lesson answer feedback");
    }
    if (item.check) {
      if (!bilingual(item.check.prompt)) throw new Error("Invalid guided activity check");
      validateOptions(item.check, true);
    }
    if (item.kind === "reflection") validateOptions(item, false);
  }
  if (content.lessonKey === speakingDraft.lessonKey) {
    const mandatory = [...speakingDraft.activities].filter((item) => item.required);
    const records = [...activities.values()].filter((item) => item.kind === "recording" && item.required);
    if (content.skill !== "speaking" || content.ieltsPart !== 1 || content.examTypes.length !== 2 ||
        mandatory.some((item) => !activities.get(item.id)?.required || activities.get(item.id).kind !== item.kind) ||
        [...speakingDraft.assets].some((asset) => !assets.has(asset.id)) ||
        records.length !== 2 || records[0].questionId !== records[1].questionId ||
        activities.get("x01_transfer")?.required !== false ||
        activities.get("x01_transfer")?.kind !== "transfer" ||
        activities.get("x01_transfer").questionId === records[0].questionId) {
      throw new Error("Invalid Speaking pilot activities, assets or recording sequence");
    }
    const actualOrder = [...steps.values()].map(({ id, activities: ids }) => [id, ids]);
    const pilotOrder = speakingDraft.steps.map(({ id, activities: ids }) => [id, ids]);
    if (JSON.stringify(actualOrder) !== JSON.stringify(pilotOrder)) throw new Error("Invalid Speaking pilot stage order");
  }
  return content;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

export function lessonContentHash(content) {
  return createHash("sha256").update(JSON.stringify(canonical(content))).digest("hex");
}

/** Explicit, idempotent draft import. No connection or publication is performed here. */
export async function seedSpeakingDraft(db) {
  validateLessonContent(speakingDraft);
  await db.transaction(async (tx) => {
    await tx.query("insert into curriculum_path_versions (curriculum_key, version) values ($1, 1) on conflict do nothing", [PILOT_CURRICULUM]);
    await tx.query(
      `insert into curriculum_lessons (key, skill, module_key, unit_key, integrated_topics)
       values ($1, 'speaking', 'speaking.foundation', 'speaking.foundation.part1', array['grammar','vocabulary'])
       on conflict do nothing`, [speakingDraft.lessonKey],
    );
    await tx.query(
      `insert into curriculum_lesson_versions (lesson_key, version, content, content_hash)
       values ($1, $2, $3::jsonb, $4) on conflict do nothing`,
      [speakingDraft.lessonKey, speakingDraft.contentVersion, JSON.stringify(speakingDraft), lessonContentHash(speakingDraft)],
    );
    await tx.query(
      `insert into curriculum_stations (key, skill, title_fa, title_en)
       values ($1, 'speaking', $2, $3) on conflict do nothing`, [PILOT_STATION, speakingDraft.title.fa, speakingDraft.title.en],
    );
    await tx.query(
      `insert into curriculum_path_stations (path_version_id, station_key, position)
       select id, $2, 1 from curriculum_path_versions where curriculum_key = $1 and version = 1 on conflict do nothing`,
      [PILOT_CURRICULUM, PILOT_STATION],
    );
    await tx.query(
      `insert into curriculum_station_mappings (path_version_id, station_key, exam_type, entry_variant, lesson_version_id)
       select p.id, $2, e.exam_type, v.entry_variant, l.id
       from curriculum_path_versions p cross join curriculum_lesson_versions l
       cross join unnest(array['academic','general']) as e(exam_type)
       cross join unnest(array['recommended','revision','unassessed']) as v(entry_variant)
       where p.curriculum_key = $1 and p.version = 1 and l.lesson_key = $3 and l.version = $4
       on conflict do nothing`, [PILOT_CURRICULUM, PILOT_STATION, speakingDraft.lessonKey, speakingDraft.contentVersion],
    );
  });
}
