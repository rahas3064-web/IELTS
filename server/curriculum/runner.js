import { ApiError } from "../core/errors.js";
import { effectiveSubscription } from "../services/billing.js";
import { recordCompletion } from "../services/completion.js";
import { mappedVersion, readPilotExecution } from "./pilot.js";

const INTRO = "intro";
const FIRST = "r01_first";
const SECOND = "r02_repeat";
const REVIEW = "f01_review";
const COMPARE = "c01_compare";
const SLOTS = new Set([FIRST, SECOND]);
const OBSERVATIONS = new Set(["continued", "restarted", "simplified", "unsure"]);
const SLOT_ORDER = [FIRST, SECOND];
const DAY = 86400000;

const problem = (reason, status = 409, details = {}) =>
  new ApiError(status, status === 404 ? "not_found" : status === 403 ? "forbidden" : status === 422 ? "validation_failed" : "conflict",
    { details: { reason, ...details } });
const copy = ({ fa, en }) => ({ fa, en });

export async function executionFor(db, id, learnerId, write = false) {
  const { rows } = await db.query(
    `select e.*, v.content, p.released, ps.entitlement_tier, ps.position
       from curriculum_executions e join curriculum_lesson_versions v on v.id = e.lesson_version_id
       join curriculum_path_versions p on p.id = e.path_version_id
       join curriculum_path_stations ps on ps.path_version_id = e.path_version_id and ps.station_key = e.station_key
       where e.id = $1 and e.user_id = $2` + (write ? " for update of e" : ""), [id, learnerId]);
  if (!rows[0]) throw problem("execution_missing", 404);
  return rows[0];
}

async function assertWritable(db, execution, now, flags) {
  if (execution.completed_at) throw problem("already_completed");
  if (!flags.includes(execution.user_id) || !execution.released) throw problem("pilot_paused", 403);
  if (execution.entitlement_tier === "premium" && (await effectiveSubscription(db, execution.user_id, now)).tier !== "premium") {
    throw problem("entitlement_required", 403);
  }
}

// Reads exclude expired audio immediately. Cleanup also retires a dependent
// second recording when its first recording expires. No progress row is erased.
export async function expirePilotAudio(db, now, executionId = null) {
  await db.query(
    `update curriculum_recordings r set audio = null, removed_at = $1
       where r.removed_at is null and ($2::uuid is null or r.execution_id = $2)
        and (r.expires_at <= $1 or exists (select 1 from curriculum_recordings first
          join curriculum_executions e on e.id = first.execution_id and e.completed_at is null
          where first.id = r.first_recording_id and (first.expires_at <= $1 or first.removed_at is not null)))`,
    [now, executionId],
  );
}

async function snapshot(db, execution, now) {
  const { rows: records } = await db.query(
    `select id, slot, first_recording_id, expires_at, duration_ms from curriculum_recordings
       where execution_id = $1 and removed_at is null and expires_at > $2`, [execution.id, now]);
  const { rows: submitted } = await db.query(
    "select activity_key, response from curriculum_activity_progress where execution_id = $1", [execution.id]);
  const progress = new Map(submitted.map((row) => [row.activity_key, row.response]));
  const first = records.find(({ slot }) => slot === FIRST);
  const second = records.find(({ slot, first_recording_id: firstId }) => slot === SECOND && (execution.completed_at || firstId === first?.id));
  const review = progress.get(REVIEW);
  const comparison = progress.get(COMPARE);
  const reviewed = Boolean(first && review?.recordingId === first.id);
  const compared = Boolean(reviewed && second && comparison?.firstId === first.id && comparison?.secondId === second.id);
  const done = new Set([...progress.keys()].filter((id) => ![REVIEW, COMPARE].includes(id)));
  if (first) done.add(FIRST);
  if (reviewed) done.add(REVIEW);
  if (second && reviewed) done.add(SECOND);
  if (compared) done.add(COMPARE);
  const required = [INTRO, ...execution.content.steps.flatMap((step) => step.activities)
    .filter((id) => execution.content.activities.find((item) => item.id === id)?.required)];
  const remaining = execution.completed_at ? [] : required.filter((id) => !done.has(id));
  return { first, second, progress, done, remaining, current: remaining[0] ?? null };
}

function publicRecording(recording) {
  return recording ? { id: recording.id, state: "accepted", expiresAt: recording.expires_at } : null;
}

function learnerActivity(item) {
  const options = (values) => values?.map(({ id, label }) => ({ id, label: copy(label) }));
  return {
    id: item.id, kind: item.kind, required: item.required, prompt: copy(item.prompt),
    options: options(item.options), example: item.example, assetIds: item.assetIds,
    check: item.check ? { prompt: copy(item.check.prompt), options: options(item.check.options) } : undefined,
  };
}

export async function lessonRunnerView(db, id, userId, now, flags) {
  const execution = await executionFor(db, id, userId);
  // Opportunistic erasure complements the isolated preview's periodic cleanup.
  await expirePilotAudio(db, now, id);
  const view = await readPilotExecution(db, userId, id);
  const state = await snapshot(db, execution, now);
  const currentStep = execution.content.steps.find(({ activities }) => activities.includes(state.current));
  const actions = execution.content.actions.map(({ id: key, label }) => ({ id: key, label: copy(label) }));
  const receipt = execution.completed_at ? await completionReceipt(db, execution) : null;
  const canWrite = flags.includes(userId) && execution.released && !execution.completed_at &&
    (execution.entitlement_tier !== "premium" || (await effectiveSubscription(db, userId, now)).tier === "premium");
  return {
    ...view,
    currentStepId: state.current === INTRO ? INTRO : currentStep?.id ?? null,
    currentActivityId: state.current,
    permittedActivities: canWrite && state.current ? [state.current] : [],
    completedActivities: [...state.done], remainingActivities: state.remaining,
    canComplete: canWrite && state.remaining.length === 0,
    receipt,
    recordings: { [FIRST]: publicRecording(state.first), [SECOND]: publicRecording(state.second) },
    review: state.done.has(REVIEW) ? state.progress.get(REVIEW) : null,
    lesson: {
      ...view.lesson,
      instruction: copy(execution.content.instruction),
      activities: execution.content.activities.map(learnerActivity),
      assets: execution.content.assets.map(({ id: key, transcript }) => ({ id: key, transcript: copy(transcript) })),
      actions,
      transferQuestion: copy(execution.content.questions.find(({ id: key }) => key ===
        execution.content.activities.find(({ kind }) => kind === "transfer").questionId).prompt),
    },
  };
}

function activityResponse(execution, state, id, body) {
  if (state.current !== id) {
    if (state.done.has(id)) return { correct: true };
    throw problem("activity_locked");
  }
  if (id === INTRO) {
    if (body.acknowledged !== true) throw problem("invalid_activity", 422);
    return { saved: { acknowledged: true } };
  }
  const item = execution.content.activities.find((entry) => entry.id === id);
  if (item.kind === "choice" || item.kind === "guided") {
    if (item.kind === "guided" && body.spoken !== true) throw problem("spoken_confirmation_required", 422);
    const check = item.kind === "choice" ? item : item.check;
    if (check && !check.options.some((option) => option.id === body.optionId)) throw problem("invalid_option", 422);
    if (check && check.correctOptionId !== body.optionId) return { correct: false, explanation: item.feedback ? copy(item.feedback) : {
      fa: "همان فکر را با عبارت ساده‌تری ادامه بده و دوباره انتخاب کن.",
      en: "Continue the same thought in simpler words, then try again.",
    } };
    return { saved: item.kind === "choice" ? { optionId: body.optionId } : { spoken: true } };
  }
  const validAction = execution.content.actions.some(({ id: key }) => key === body.actionId);
  if (item.kind === "review" && validAction && OBSERVATIONS.has(body.observation) && body.listened === true) {
    if (body.recordingId !== state.first?.id) throw problem("stale_recording");
    return { saved: { recordingId: state.first.id, observation: body.observation, actionId: body.actionId } };
  }
  if (item.kind === "reflection" && validAction && item.options.some(({ id: key }) => key === body.reflection) && body.listened === true) {
    if (body.firstId !== state.first?.id || body.secondId !== state.second?.id) throw problem("stale_recording");
    const marked = [state.first, state.second].find((recording) => recording.id === body.marker?.recordingId);
    if (!marked || !Number.isInteger(body.marker.timeMs) || body.marker.timeMs < 0 || body.marker.timeMs > marked.duration_ms) {
      throw problem("invalid_marker", 422);
    }
    return { saved: { firstId: state.first.id, secondId: state.second.id, reflection: body.reflection, actionId: body.actionId, marker: body.marker } };
  }
  throw problem("invalid_activity", 422);
}

export async function submitActivity(db, args, activityId, body) {
  return db.transaction(async (tx) => {
    const execution = await executionFor(tx, args.id, args.userId, true);
    await assertWritable(tx, execution, args.now, args.flags);
    const state = await snapshot(tx, execution, args.now);
    const result = activityResponse(execution, state, activityId, body ?? {});
    if (!result.saved) return result;
    await tx.query(
      `insert into curriculum_activity_progress (execution_id, activity_key, response) values ($1,$2,$3::jsonb)
       on conflict (execution_id, activity_key) do update set response = excluded.response`,
      [args.id, activityId, JSON.stringify(result.saved)]);
    return { correct: true };
  });
}

export async function recordAudio(db, args, slot, requestKey, bytes, declaredMime, validate) {
  if (!SLOTS.has(slot)) throw problem("activity_missing", 404);
  // Validate outside the transaction, then recheck ordering under the row lock.
  const original = await executionFor(db, args.id, args.userId);
  await assertWritable(db, original, args.now, args.flags);
  const validated = await validate(bytes, declaredMime);
  return db.transaction(async (tx) => {
    const execution = await executionFor(tx, args.id, args.userId, true);
    const { rows: receipts } = await tx.query(
      "select id, slot, digest, removed_at, expires_at from curriculum_recordings where execution_id = $1 and request_key = $2",
      [args.id, requestKey]);
    if (receipts[0]) {
      const saved = receipts[0];
      if (saved.slot !== slot || saved.digest !== validated.digest) throw problem("request_key_conflict");
      if (saved.removed_at || saved.expires_at <= args.now) throw problem("recording_unavailable");
      return { created: false, recording: publicRecording(saved) };
    }
    await assertWritable(tx, execution, args.now, args.flags);
    await expirePilotAudio(tx, args.now, args.id);
    const state = await snapshot(tx, execution, args.now);
    const previous = slot === FIRST ? state.first : state.second;
    if (state.current !== slot && !previous) throw problem("activity_locked");
    if (slot === SECOND && (!state.first || !state.done.has(REVIEW))) throw problem("review_required");
    const { rows: duplicate } = await tx.query(
      "select 1 from curriculum_recordings where execution_id = $1 and slot <> $2 and digest = $3",
      [args.id, slot, validated.digest]);
    if (duplicate.length) throw problem("duplicate_audio", 422);
    const retired = SLOT_ORDER.slice(SLOT_ORDER.indexOf(slot));
    await tx.query(
      "update curriculum_recordings set audio = null, removed_at = $2 where execution_id = $1 and slot = any($3::text[]) and removed_at is null",
      [args.id, args.now, retired]);
    const { rows } = await tx.query(
      `insert into curriculum_recordings (execution_id, slot, request_key, digest, mime, duration_ms, audio, expires_at, first_recording_id, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id, expires_at`,
      [args.id, slot, requestKey, validated.digest, validated.mime, validated.durationMs, bytes,
        new Date(args.now.getTime() + args.retentionDays * DAY), slot === SECOND ? state.first.id : null, args.now]);
    return { created: true, recording: publicRecording(rows[0]) };
  });
}

export async function getRecording(db, args, recordingId, withAudio) {
  await executionFor(db, args.id, args.userId);
  await expirePilotAudio(db, args.now, args.id);
  const { rows } = await db.query(
    "select id, expires_at, mime" + (withAudio ? ", audio" : "") +
      " from curriculum_recordings where execution_id = $1 and id = $2 and removed_at is null and expires_at > $3",
    [args.id, recordingId, args.now]);
  if (!rows[0]) throw problem("recording_missing", 404);
  return rows[0];
}

export async function removeRecording(db, args, recordingId) {
  return db.transaction(async (tx) => {
    const execution = await executionFor(tx, args.id, args.userId, true);
    const { rows } = await tx.query("select id, slot from curriculum_recordings where execution_id = $1 and id = $2", [args.id, recordingId]);
    if (!rows[0]) throw problem("recording_missing", 404);
    await tx.query(
      `update curriculum_recordings set audio = null, removed_at = $3
       where execution_id = $1 and removed_at is null and (id = $2 or ($4 and first_recording_id = $2))`,
      [args.id, recordingId, args.now, !execution.completed_at]);
  });
}

async function nextAvailability(db, execution, now) {
  const { rows } = await db.query(
    `select ps.station_key, ps.entitlement_tier, s.skill,
       exists (select 1 from curriculum_prerequisites p where p.path_version_id = ps.path_version_id
         and p.station_key = ps.station_key
         and not exists (select 1 from curriculum_executions e where e.path_version_id = p.path_version_id
           and e.station_key = p.requires_station_key and e.user_id = $3 and e.exam_type = $4 and e.completed_at is not null)) as blocked
       from curriculum_path_stations ps join curriculum_stations s on s.key = ps.station_key
       where ps.path_version_id = $1 and ps.position > $2 order by ps.position limit 1`,
    [execution.path_version_id, execution.position, execution.user_id, execution.exam_type]);
  const next = rows[0];
  if (!next) return { reason: "next_content_missing" };
  if (next.blocked) return { reason: "prerequisite_required" };
  if (next.entitlement_tier === "premium" && (await effectiveSubscription(db, execution.user_id, now)).tier !== "premium") {
    return { reason: "entitlement_required" };
  }
  const variant = execution.entry_status === "assessed_in_range" ? "recommended" :
    execution.entry_status === "assessed_revision" ? "revision" : "unassessed";
  const result = await mappedVersion(db, execution.path_version_id, next.station_key, execution.exam_type, variant, next.skill);
  return result.reason ? { reason: result.reason } : { reason: "next_station_outside_pilot" };
}

async function completionReceipt(db, execution) {
  const { rows } = await db.query("select * from curriculum_completion_receipts where execution_id = $1", [execution.id]);
  const receipt = rows[0];
  return {
    completionId: execution.id, completedAt: new Date(execution.completed_at).toISOString(),
    next: { available: Boolean(receipt?.next_station_key), stationKey: receipt?.next_station_key ?? null, reason: receipt?.next_reason ?? "next_content_missing" },
  };
}

export async function completeExecution(db, args) {
  return db.transaction(async (tx) => {
    const execution = await executionFor(tx, args.id, args.userId, true);
    if (execution.completed_at) return completionReceipt(tx, execution);
    await assertWritable(tx, execution, args.now, args.flags);
    const state = await snapshot(tx, execution, args.now);
    if (state.remaining.length) throw problem("completion_requirements_missing", 409, { missingRequirements: state.remaining });
    await tx.query("update curriculum_executions set completed_at = $2 where id = $1", [args.id, args.now]);
    const next = await nextAvailability(tx, execution, args.now);
    await tx.query("insert into curriculum_completion_receipts (execution_id, next_reason) values ($1,$2)", [args.id, next.reason]);
    await recordCompletion(tx, { userId: args.userId, activityType: "lesson", sourceId: execution.id }, args.now);
    return completionReceipt(tx, { ...execution, completed_at: args.now });
  });
}
