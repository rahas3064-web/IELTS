import { effectiveSubscription } from "../services/billing.js";
import { lessonContentHash, validateLessonContent } from "./content.js";
import { PILOT_CURRICULUM, PILOT_STATION, speakingDraft } from "./speaking-draft.js";

const ENTRY_POLICY_VERSION = 2;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isExecutionId = (id) => typeof id === "string" && UUID.test(id);

export function pilotFlags(config = {}) {
  const cohort = new Set(String(config.SPEAKING_PILOT_USER_IDS ?? "").split(",").map((id) => id.trim().toLowerCase()).filter(isExecutionId));
  const speakingPilot = config.SPEAKING_PILOT === "true";
  // REC-005A has no external processing path, even if a future flag is configured early.
  return { speakingPilot, speakingPilotExternalFeedback: false, includes: (id) => speakingPilot && cohort.has(String(id).toLowerCase()) };
}

export function placementEntry({ anyCompletedAssessment, assessment, hasExplicitSkip }) {
  if (assessment) {
    const level = Number(assessment.band);
    if (level < 5) return { reason: "below_range", entryStatus: null, variant: null };
    if (level > 5.5) return { reason: null, entryStatus: "assessed_revision", variant: "revision" };
    return { reason: null, entryStatus: "assessed_in_range", variant: "recommended" };
  }
  if (anyCompletedAssessment) return { reason: null, entryStatus: "unassessed_missing_speaking", variant: "unassessed" };
  if (hasExplicitSkip) return { reason: null, entryStatus: "unassessed_skipped", variant: "unassessed" };
  return { reason: "placement_choice_required", entryStatus: null, variant: null };
}

async function placementEvidence(db, userId, examType, now) {
  const { rows } = await db.query(
    `select p.id, s.band,
       e.skill_attempt_id is not null and e.band = s.band and e.verified_at >= s.completed_at
         and e.verified_at <= $3 as valid
     from placement_attempts p
     join placement_versions v on v.id = p.version_id and v.exam_type = $2
       and v.status = 'published' and not v.is_dev_fixture
     left join placement_skill_attempts s on s.attempt_id = p.id and s.skill = 'speaking' and s.status = 'completed'
     left join curriculum_speaking_evidence e on e.skill_attempt_id = s.id
     where p.user_id = $1 and p.status = 'completed' and p.completed_at <= $3
     order by p.completed_at desc, p.id desc limit 1`,
    [userId, examType, now],
  );
  return { anyCompletedAssessment: rows.length > 0, assessment: rows[0]?.valid ? rows[0] : null };
}

async function openExecution(db, userId, pathId, stationKey) {
  const { rows } = await db.query(
    `select * from curriculum_executions where user_id = $1 and path_version_id = $2
       and station_key = $3 and completed_at is null`, [userId, pathId, stationKey],
  );
  return rows[0] ?? null;
}

/** Reuse the published, hash-verified lesson snapshot. Never consult the legacy path. */
export async function mappedVersion(db, pathId, stationKey, examType, variant, stationSkill) {
  const { rows } = await db.query(
    `select v.id, v.lesson_key, v.version, v.content, v.content_hash, v.published_at, l.skill
     from curriculum_station_mappings m
     join curriculum_lesson_versions v on v.id = m.lesson_version_id
     join curriculum_lessons l on l.key = v.lesson_key
     where m.path_version_id = $1 and m.station_key = $2 and m.exam_type = $3 and m.entry_variant = $4`,
    [pathId, stationKey, examType, variant],
  );
  const version = rows[0];
  if (!version) return { reason: "mapping_missing" };
  if (rows.length !== 1 || version.skill !== stationSkill || (stationKey === PILOT_STATION && version.lesson_key !== speakingDraft.lessonKey) ||
      version.content?.skill !== version.skill || version.content?.lessonKey !== version.lesson_key ||
      version.content?.contentVersion !== version.version || !version.content?.examTypes?.includes(examType)) {
    return { reason: "mapping_incompatible" };
  }
  if (!version.published_at) return { reason: "lesson_unpublished" };
  try {
    validateLessonContent(version.content, { published: true });
    if (lessonContentHash(version.content) !== version.content_hash) return { reason: "mapping_incompatible" };
  } catch {
    return { reason: "mapping_incompatible" };
  }
  const { rows: matchedAssets } = await db.query(
    `select a.asset_key, a.checksum, m.mime from curriculum_lesson_assets a join media_assets m on m.id = a.media_id
       where a.lesson_version_id = $1 and m.kind = 'audio'`, [version.id],
  );
  if (version.content.assets.some((asset) =>
    !matchedAssets.some((approved) => approved.asset_key === asset.id && approved.checksum === asset.checksum && approved.mime === asset.mime))) {
    return { reason: "lesson_assets_unavailable" };
  }
  return { version };
}

export async function pilotEligibility(db, { userId, stationKey, flags, now, explicitSkip = false }) {
  if (!flags.includes(userId) || stationKey !== PILOT_STATION) return { reason: "pilot_unavailable" };
  const { rows: profiles } = await db.query("select exam_type from learner_profiles where user_id = $1", [userId]);
  const examType = profiles[0]?.exam_type;
  if (!["academic", "general"].includes(examType)) return { reason: "exam_type_required" };
  const evidence = await placementEvidence(db, userId, examType, now);
  const entry = placementEntry({ ...evidence, hasExplicitSkip: explicitSkip });
  if (entry.reason === "below_range") return entry;
  const { rows: stations } = await db.query(
    `select p.id, ps.entitlement_tier, s.skill
      from curriculum_path_versions p join curriculum_path_stations ps on ps.path_version_id = p.id
      join curriculum_stations s on s.key = ps.station_key
      where p.curriculum_key = $1 and p.released and ps.station_key = $2`, [PILOT_CURRICULUM, stationKey],
  );
  const station = stations[0];
  if (!station) return { ...entry, reason: "mapping_missing" };
  if (station.entitlement_tier === "premium" && (await effectiveSubscription(db, userId, now)).tier !== "premium") {
    return { ...entry, reason: "entitlement_required" };
  }
  const { rows: missing } = await db.query(
    `select 1 from curriculum_prerequisites p where p.path_version_id = $1 and p.station_key = $2
       and not exists (select 1 from curriculum_executions e where e.path_version_id = p.path_version_id
         and e.station_key = p.requires_station_key and e.user_id = $3 and e.exam_type = $4 and e.completed_at is not null)
       limit 1`, [station.id, stationKey, userId, examType],
  );
  if (missing.length) return { ...entry, reason: "prerequisite_required" };

  const existing = await openExecution(db, userId, station.id, stationKey);
  if (existing) {
    if (existing.exam_type !== examType) return { ...entry, reason: "execution_exam_changed" };
    return { reason: null, entryStatus: existing.entry_status, existing };
  }
  if (entry.reason) return entry;
  const mapped = await mappedVersion(db, station.id, stationKey, examType, entry.variant, station.skill);
  if (!mapped.version) return { ...entry, reason: mapped.reason };
  return { ...entry, version: mapped.version, pathId: station.id, examType, assessmentId: evidence.assessment?.id ?? null };
}

export async function startPilot(db, { userId, stationKey, flags, now, entryMode, requestKey }) {
  if (!flags.includes(userId) || stationKey !== PILOT_STATION) return { reason: "pilot_unavailable" };
  return db.transaction(async (tx) => {
    // Lock the learner so starts under different request keys still converge.
    await tx.query("select id from users where id = $1 for update", [userId]);
    const { rows } = await tx.query(
      `select r.station_key as requested_station, r.entry_mode, e.* from curriculum_start_requests r
       join curriculum_executions e on e.id = r.execution_id and e.user_id = r.user_id
       where r.user_id = $1 and r.request_key = $2`, [userId, requestKey],
    );
    if (rows[0]) {
      if (rows[0].requested_station !== stationKey || rows[0].entry_mode !== entryMode) return { reason: "request_key_conflict" };
      return { execution: rows[0], created: false };
    }

    const eligible = await pilotEligibility(tx, { userId, stationKey, flags, now, explicitSkip: entryMode === "continue_unassessed" });
    if (eligible.reason) return eligible;
    let execution = eligible.existing;
    if (!execution) {
      const { content, id } = eligible.version;
      const questionId = content.activities.find((item) => item.id === "r01_first").questionId;
      const result = await tx.query(
        `insert into curriculum_executions (user_id, path_version_id, station_key, lesson_version_id, exam_type,
           entry_status, entry_policy_version, assessment_id, completion_policy_version, question_id)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
        [userId, eligible.pathId, stationKey, id, eligible.examType, eligible.entryStatus, ENTRY_POLICY_VERSION,
          eligible.assessmentId, content.completionPolicyVersion, questionId],
      );
      execution = result.rows[0];
    }
    await tx.query(
      `insert into curriculum_start_requests (user_id, request_key, station_key, entry_mode, execution_id)
       values ($1,$2,$3,$4,$5)`, [userId, requestKey, stationKey, entryMode, execution.id],
    );
    return { execution, created: !eligible.existing };
  });
}

export function publicExecution(row) {
  return {
    executionId: row.id,
    stationKey: row.station_key,
    lessonVersionId: row.lesson_version_id,
    examType: row.exam_type,
    entryStatus: row.entry_status,
    state: row.completed_at ? "completed" : "learning",
  };
}

export async function readPilotExecution(db, userId, id) {
  const { rows } = await db.query(
    `select e.*, v.lesson_key, v.version, v.content, v.content_hash
       from curriculum_executions e join curriculum_lesson_versions v on v.id = e.lesson_version_id
       where e.id = $1 and e.user_id = $2`, [id, userId],
  );
  const row = rows[0];
  if (!row) return null;
  const { content } = row;
  const question = content.questions.find(({ id: questionId }) => questionId === row.question_id);
  const publicCopy = ({ fa, en }) => ({ fa, en });
  return {
    ...publicExecution(row),
    currentStepId: row.completed_at ? null : content.steps[0].id,
    lesson: {
      key: row.lesson_key, version: row.version, schemaVersion: content.schemaVersion, contentHash: row.content_hash,
      skill: content.skill, ieltsPart: content.ieltsPart, title: publicCopy(content.title),
      durationMinutes: { min: content.durationMinutes.min, max: content.durationMinutes.max },
      instructionalBandRange: { min: content.instructionalBandRange.min, max: content.instructionalBandRange.max },
      objectives: content.objectives.map(publicCopy),
      steps: content.steps.map(({ id, activities }) => ({ id, activities })),
      question: { id: question.id, prompt: publicCopy(question.prompt) },
    },
  };
}
