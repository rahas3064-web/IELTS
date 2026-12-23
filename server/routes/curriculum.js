import express from "express";
import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import { ApiError } from "../core/errors.js";
import { isExecutionId, pilotEligibility, pilotFlags, publicExecution, readPilotExecution, startPilot } from "../curriculum/pilot.js";
import { PILOT_STATION } from "../curriculum/speaking-draft.js";
import { validateRecording } from "../curriculum/audio.js";
import { completeExecution, executionFor, getRecording, lessonRunnerView, recordAudio, removeRecording, submitActivity } from "../curriculum/runner.js";
import { MAX_SPEAKING_BYTES } from "../speaking-storage.js";
import { wrap } from "./util.js";

const REQUEST_KEY = /^[A-Za-z0-9._:-]{1,128}$/;
const MODES = new Set(["placement_result", "continue_unassessed"]);

function startError(reason) {
  const details = { reason };
  if (reason === "pilot_unavailable") return new ApiError(404, "not_found", { details });
  if (reason === "entitlement_required") return new ApiError(403, "forbidden", { details });
  return new ApiError(409, "conflict", { details });
}

function notFound() {
  return new ApiError(404, "not_found");
}

function sendAudio(req, res, audio, mime) {
  const buffer = Buffer.from(audio);
  res.set({ "Cache-Control": "private, no-store", "Content-Type": mime, "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff" });
  const range = req.get("range");
  if (!range) return res.send(buffer);
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const start = match?.[1] ? Number(match[1]) : Math.max(0, buffer.length - Number(match?.[2]));
  const end = match?.[1] && match[2] ? Math.min(Number(match[2]), buffer.length - 1) : buffer.length - 1;
  if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || start > end) {
    return res.set("Content-Range", `bytes */${buffer.length}`).status(416).end();
  }
  return res.set("Content-Range", `bytes ${start}-${end}/${buffer.length}`).status(206).send(buffer.subarray(start, end + 1));
}

export function curriculumRoutes(ctx, config = {}, { mediaDir } = {}) {
  const router = express.Router();
  const flags = pilotFlags(config);
  const auth = ctx.requireUser({ kind: "learner" });
  const getContext = (req) => ({ userId: req.user.id, stationKey: req.params.stationKey, flags, now: ctx.now() });
  const getExecution = (req) => {
    if (!isExecutionId(req.params.id)) throw notFound();
    return { id: req.params.id, userId: req.user.id, now: ctx.now(), flags };
  };
  const getRecordingId = (req) => {
    if (!isExecutionId(req.params.recordingId)) throw notFound();
    return req.params.recordingId;
  };
  const duration = Number(config.SPEAKING_PILOT_AUDIO_RETENTION_DAYS ?? 30);
  const retentionDays = Number.isInteger(duration) && duration > 0 && duration <= 30 ? duration : 30;
  const validating = new Set();
  const requireIsolatedEngine = (_req, _res, next) => {
    if (config.NODE_ENV === "production") return next(notFound());
    next();
  };

  router.get("/path/stations/:stationKey/eligibility", auth, wrap(async (req, res) => {
    const context = getContext(req);
    const outcome = await pilotEligibility(ctx.db, context);
    if (outcome.reason === "pilot_unavailable") throw startError(outcome.reason);
    const preview = outcome.reason === "placement_choice_required"
      ? await pilotEligibility(ctx.db, { ...context, explicitSkip: true })
      : outcome;
    const { rows: completed } = await ctx.db.query(
      `select e.id, r.next_station_key, r.next_reason from curriculum_executions e
       join curriculum_completion_receipts r on r.execution_id = e.id
       join curriculum_path_versions p on p.id = e.path_version_id and p.released
       join learner_profiles l on l.user_id = e.user_id and l.exam_type = e.exam_type
       where e.user_id = $1 and e.station_key = $2 and e.completed_at is not null
       order by e.completed_at desc, e.id desc limit 1`, [context.userId, context.stationKey],
    );
    const executionId = outcome.existing?.id ?? completed[0]?.id;
    const lesson = executionId
      ? (await readPilotExecution(ctx.db, context.userId, executionId))?.lesson
      : preview.version?.content;
    res.set("Cache-Control", "private, no-store").json({
      eligible: !outcome.reason,
      reason: outcome.reason ?? null,
      entryStatus: outcome.entryStatus ?? null,
      recommended: !outcome.reason && outcome.entryStatus === "assessed_in_range",
      assignedStationKey: !outcome.reason && outcome.entryStatus === "assessed_in_range" ? req.params.stationKey : null,
      resumeExecutionId: outcome.existing?.id ?? null,
      completedExecutionId: completed[0]?.id ?? null,
      nextLesson: completed[0] ? { available: Boolean(completed[0].next_station_key), reason: completed[0].next_reason } : null,
      canContinueUnassessed: config.NODE_ENV !== "production" && outcome.reason === "placement_choice_required" && !preview.reason,
      station: lesson && (config.NODE_ENV !== "production" || completed[0]) ? { title: lesson.title, durationMinutes: lesson.durationMinutes } : null,
    });
  }));

  router.post("/path/stations/:stationKey/start", ctx.originGuard, auth, wrap(async (req, res) => {
    if (!flags.includes(req.user.id) || req.params.stationKey !== PILOT_STATION) throw startError("pilot_unavailable");
    const requestKey = req.get("Idempotency-Key") ?? "";
    const entryMode = req.body?.entryMode ?? "placement_result";
    if (!REQUEST_KEY.test(requestKey) || !MODES.has(entryMode)) {
      throw new ApiError(400, "validation_failed", { details: { reason: "invalid_start_request" } });
    }
    const result = await startPilot(ctx.db, { ...getContext(req), entryMode, requestKey });
    if (result.reason) throw startError(result.reason);
    const execution = publicExecution(result.execution);
    res.set("Cache-Control", "private, no-store").status(result.created ? 201 : 200).json({
      ...execution,
      lessonUrl: `/app/lesson-executions/${execution.executionId}`,
      executionUrl: `/api/lesson-executions/${execution.executionId}`,
    });
  }));

  router.get("/lesson-executions/:id", auth, wrap(async (req, res) => {
    if (!isExecutionId(req.params.id)) throw new ApiError(404, "not_found");
    const execution = await lessonRunnerView(ctx.db, req.params.id, req.user.id, ctx.now(), flags);
    res.set("Cache-Control", "private, no-store").json(execution);
  }));

  router.put("/lesson-executions/:id/activities/:activityId", requireIsolatedEngine, ctx.originGuard, auth, wrap(async (req, res) => {
    res.json(await submitActivity(ctx.db, getExecution(req), req.params.activityId, req.body));
  }));
  router.post("/lesson-executions/:id/activities/:activityId/recordings", requireIsolatedEngine, ctx.originGuard, auth,
    express.raw({ type: ["audio/webm", "audio/mp4"], limit: MAX_SPEAKING_BYTES }),
    wrap(async (req, res) => {
      const requestKey = req.get("Idempotency-Key") ?? "";
      if (!REQUEST_KEY.test(requestKey)) throw new ApiError(400, "validation_failed", { details: { reason: "invalid_request_key" } });
      if (!req.is(["audio/webm", "audio/mp4"])) throw new ApiError(415, "validation_failed", { details: { reason: "audio_format" } });
      const args = { ...getExecution(req), retentionDays };
      if (validating.has(args.id) || validating.size >= 4) {
        throw new ApiError(429, "rate_limited", { details: { reason: "validation_busy", retryAfter: 1 } });
      }
      validating.add(args.id);
      try {
        const result = await recordAudio(ctx.db, args, req.params.activityId, requestKey, req.body, req.get("content-type"), validateRecording);
        res.set("Cache-Control", "private, no-store").status(result.created ? 201 : 200).json(result.recording);
      } finally {
        validating.delete(args.id);
      }
    }));
  router.get("/lesson-executions/:id/recordings/:recordingId", requireIsolatedEngine, auth, wrap(async (req, res) => {
    const recording = await getRecording(ctx.db, getExecution(req), getRecordingId(req), false);
    res.set("Cache-Control", "private, no-store").json({ id: recording.id, state: "accepted", expiresAt: recording.expires_at });
  }));
  router.get("/lesson-executions/:id/recordings/:recordingId/audio", requireIsolatedEngine, auth, wrap(async (req, res) => {
    const recording = await getRecording(ctx.db, getExecution(req), getRecordingId(req), true);
    sendAudio(req, res, recording.audio, recording.mime);
  }));
  router.delete("/lesson-executions/:id/recordings/:recordingId", requireIsolatedEngine, ctx.originGuard, auth, wrap(async (req, res) => {
    await removeRecording(ctx.db, getExecution(req), getRecordingId(req));
    res.status(204).end();
  }));
  router.post("/lesson-executions/:id/complete", requireIsolatedEngine, ctx.originGuard, auth, wrap(async (req, res) => {
    res.json(await completeExecution(ctx.db, getExecution(req)));
  }));

  router.get("/lesson-executions/:id/assets/:assetKey/audio", requireIsolatedEngine, auth, wrap(async (req, res) => {
    const args = getExecution(req);
    const execution = await executionFor(ctx.db, args.id, args.userId);
    const { rows } = await ctx.db.query(
      `select m.storage_key, m.mime from curriculum_lesson_assets a join media_assets m on m.id = a.media_id
       where a.lesson_version_id = $1 and a.asset_key = $2 and m.kind = 'audio'`,
      [execution.lesson_version_id, req.params.assetKey]);
    if (!rows[0] || !mediaDir) throw notFound();
    const root = await realpath(mediaDir).catch(() => null);
    const file = root ? await realpath(path.resolve(root, rows[0].storage_key)).catch(() => null) : null;
    if (!root || !file || !file.startsWith(root + path.sep) || !(await stat(file).catch(() => null))?.isFile()) throw notFound();
    res.type(rows[0].mime).set("Cache-Control", "private, no-store");
    res.sendFile(file, { cacheControl: false, dotfiles: "deny" });
  }));
  return router;
}
