import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { insert, newUser } from "../../db/test-helpers.js";
import { createSessionService } from "../auth/sessions.js";
import { PILOT_STATION } from "../curriculum/speaking-draft.js";
import { createTestApp, TEST_SECRETS } from "../test-support/http-app.js";
import { fixtureBytes, publishSyntheticLesson } from "../test-support/speaking-pilot-fixture.js";
import { validateRecording } from "../curriculum/audio.js";

const ids = Array.from({ length: 10 }, () => randomUUID());
let app;
let cursor = 0;
let webm;
let mp4;
let calls = [];

beforeAll(async () => {
  const originalFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (url, opts) => {
    const host = new URL(url).hostname;
    if (host !== "127.0.0.1") {
      calls.push(host);
      throw new Error("Non-loopback fetch denied in pilot tests");
    }
    return originalFetch(url, opts);
  });
  app = await createTestApp({ config: { SPEAKING_PILOT: "true", SPEAKING_PILOT_USER_IDS: ids.join(","), SPEAKING_PILOT_AUDIO_RETENTION_DAYS: "1" } });
  await publishSyntheticLesson(app.db);
  webm = fixtureBytes("webm", { duration: 0.5 });
  mp4 = fixtureBytes("mp4", { pitch: 183 });
});
afterAll(async () => {
  try { expect(calls).toEqual([]); }
  finally {
    await app?.close();
    vi.unstubAllGlobals();
  }
});

async function learner() {
  const id = ids[cursor++];
  await newUser(app.db, { id });
  await app.markReady(id);
  const session = await createSessionService({
    db: app.db, secret: TEST_SECRETS.SESSION_SECRET, now: app.clock.now,
  }).start({ userId: id });
  const device = app.client();
  device.jar.set("bd_session", session.cookieValue);
  const started = await device.request("POST", `/api/path/stations/${PILOT_STATION}/start`, {
    body: { entryMode: "continue_unassessed" }, headers: { "Idempotency-Key": randomUUID() },
  });
  expect(started.status).toBe(201);
  const base = started.json.executionUrl;
  return {
    id, executionId: started.json.executionId, base, device,
    view: async () => (await device.request("GET", base)).json,
    submit: (key, body) => device.request("PUT", base + "/activities/" + key, { body }),
    complete: () => device.request("POST", base + "/complete"),
    delete: (recordingId) => device.request("DELETE", base + "/recordings/" + recordingId),
    upload: async (slot, body, mime, key = randomUUID(), origin = app.base) => {
      const response = await fetch(app.base + base + "/activities/" + slot + "/recordings", {
        method: "POST", body,
        headers: { cookie: device.cookieHeader(), origin, "content-type": mime, "idempotency-key": key, "x-duration-sec": "0.001" },
      });
      return { status: response.status, json: await response.json() };
    },
  };
}

async function teach(user) {
  for (const [key, body] of [
    ["intro", { acknowledged: true }], ["l01_compare", { optionId: "a03" }], ["l02_notice", { optionId: "describe" }],
    ["g01_pause_continue", { spoken: true }], ["g02_repair", { spoken: true, optionId: "continue" }], ["g03_rephrase", { spoken: true }],
  ]) expect((await user.submit(key, body)).json.correct).toBe(true);
}
const review = (user, recordingId) => user.submit("f01_review", {
  listened: true, recordingId, observation: "unsure", actionId: "pause_then_continue",
});
const compare = (user, firstId, secondId) => user.submit("c01_compare", {
  listened: true, firstId, secondId, reflection: "harder", actionId: "keep_natural_pace", marker: { recordingId: secondId, timeMs: 200 },
});

it("keeps answers protected, corrects wrong choices, sequences activities and resumes after reload", async () => {
  const user = await learner();
  const before = await user.view();
  expect(before.currentActivityId).toBe("intro");
  expect(JSON.stringify(before)).not.toMatch(/correctOptionId|storage_key|mastery|"band"/);
  expect((await user.submit("g01_pause_continue", { spoken: true })).status).toBe(409);
  expect((await user.complete()).json.error.details.missingRequirements).toContain("r02_repeat");
  await user.submit("intro", { acknowledged: true });
  const wrong = await user.submit("l01_compare", { optionId: "a02" });
  expect(wrong.json).toMatchObject({ correct: false, explanation: { en: expect.any(String) } });
  expect((await user.view()).currentActivityId).toBe("l01_compare");
  await user.submit("l01_compare", { optionId: "a03" });
  expect((await user.view()).currentActivityId).toBe("l02_notice");
});

it("validates actual WebM/Opus and MP4/AAC, short signals, size, duration, silence, noise and corrupted data", async () => {
  expect(await validateRecording(webm, "audio/webm")).toMatchObject({ mime: "audio/webm", durationMs: expect.any(Number) });
  expect((await validateRecording(webm, "audio/webm")).durationMs).toBeLessThan(1000);
  expect(await validateRecording(mp4, "audio/mp4")).toMatchObject({ mime: "audio/mp4" });
  await expect(validateRecording(webm, "audio/mp4")).rejects.toMatchObject({ details: { reason: "audio_format" } });
  await expect(validateRecording(Buffer.alloc(3145729), "audio/webm")).rejects.toMatchObject({ status: 413 });
  await expect(validateRecording(webm.subarray(0, 100), "audio/webm")).rejects.toMatchObject({ details: { reason: "audio_corrupt" } });
  await expect(validateRecording(fixtureBytes("webm", { kind: "silence" }), "audio/webm")).rejects.toMatchObject({ details: { reason: "silent" } });
  await expect(validateRecording(fixtureBytes("webm", { kind: "noise" }), "audio/webm")).rejects.toMatchObject({ details: { reason: "background_noise" } });
  await expect(validateRecording(fixtureBytes("mp4", { duration: 62 }), "audio/mp4")).rejects.toMatchObject({ details: { reason: "audio_too_long" } });
});

it("processes both recordings, prevents duplicates, keeps audio private and returns one completion receipt concurrently", async () => {
  const user = await learner();
  await teach(user);
  const requestId = randomUUID();
  const rejectedOrigin = await user.upload("r01_first", webm, "audio/webm", requestId, "http://untrusted.invalid");
  expect(rejectedOrigin.status).toBe(403);
  const malformed = await user.upload("r01_first", webm.subarray(0, 100), "audio/webm", requestId);
  expect(malformed.status).toBe(422);
  const first = await user.upload("r01_first", webm, "audio/webm", requestId);
  expect(first.status).toBe(201);
  expect((await user.upload("r01_first", webm, "audio/webm", requestId)).json).toEqual(first.json);
  expect((await user.upload("r01_first", mp4, "audio/mp4", requestId)).status).toBe(409);
  expect((await user.upload("r02_repeat", mp4, "audio/mp4")).status).toBe(409);
  expect((await review(user, first.json.id)).status).toBe(200);
  expect((await user.upload("r02_repeat", webm, "audio/webm")).json.error.details.reason).toBe("duplicate_audio");
  const second = await user.upload("r02_repeat", mp4, "audio/mp4");
  expect(second.status).toBe(201);
  const audioPath = user.base + "/recordings/" + second.json.id + "/audio";
  const stranger = await learner();
  expect((await stranger.device.request("GET", audioPath)).status).toBe(404);
  const playback = await user.device.request("GET", audioPath, { headers: { range: "bytes=0-1" } });
  expect(playback.status).toBe(206);
  expect(playback.headers.get("cache-control")).toBe("private, no-store");
  expect((await user.complete()).status).toBe(409);
  expect((await compare(user, first.json.id, second.json.id)).status).toBe(200);
  expect((await user.submit("x01_transfer", {})).status).toBe(409);
  const before = await user.device.request("GET", "/api/frame");
  expect(before.json.streak.activeToday).toBe(false);
  expect(before.json.dailyGoal.done).toBe(0);
  const completions = await Promise.all([user.complete(), user.complete()]);
  expect(completions.map(({ status }) => status)).toEqual([200, 200]);
  expect(completions[0].json).toEqual(completions[1].json);
  expect(completions[0].json.next).toMatchObject({ available: false, reason: "next_content_missing" });
  const station = await user.device.request("GET", `/api/path/stations/${PILOT_STATION}/eligibility`);
  expect(station.json).toMatchObject({
    resumeExecutionId: null, completedExecutionId: user.executionId,
    nextLesson: { available: false, reason: "next_content_missing" },
    station: { title: { fa: "روان‌تر صحبت کن", en: "Find Your Flow" } },
  });
  expect((await user.delete(first.json.id)).status).toBe(204);
  expect((await user.device.request("GET", user.base + "/recordings/" + first.json.id + "/audio")).status).toBe(404);
  expect((await user.device.request("GET", audioPath)).status).toBe(200);
  expect((await user.complete()).json).toEqual(completions[0].json);
  const { rows } = await app.db.query("select count(*)::int as n from curriculum_completion_receipts where execution_id = $1", [user.executionId]);
  expect(rows[0].n).toBe(1);
  const frame = (await user.device.request("GET", "/api/frame")).json;
  expect(frame.streak).toMatchObject({ current: 1, activeToday: true });
  expect(frame.dailyGoal.done).toBe(1);
  expect(frame.week.days.flatMap((day) => day.activities)).toEqual([
    expect.objectContaining({ type: "lesson", sourceId: user.executionId, titleEn: "Find Your Flow" }),
  ]);
  expect(frame.xp).toBeNull();
  expect(frame.badges).toHaveLength(0);
  expect((await app.db.query("select count(*)::int as n from xp_ledger where user_id = $1", [user.id])).rows[0].n).toBe(0);
});

it("recovers first and second recordings independently on replacement, expiry or deletion", async () => {
  const user = await learner();
  await teach(user);
  const first = (await user.upload("r01_first", webm, "audio/webm")).json;
  await review(user, first.id);
  const second = (await user.upload("r02_repeat", mp4, "audio/mp4")).json;
  await compare(user, first.id, second.id);
  await user.delete(second.id);
  expect((await user.view()).currentActivityId).toBe("r02_repeat");
  const secondAgain = (await user.upload("r02_repeat", mp4, "audio/mp4")).json;
  await compare(user, first.id, secondAgain.id);

  const replacement = await user.upload("r01_first", fixtureBytes("webm", { pitch: 207 }), "audio/webm");
  expect(replacement.status).toBe(201);
  let status = await user.view();
  expect(status.currentActivityId).toBe("f01_review");
  expect(status.recordings.r02_repeat).toBeNull();
  expect(status.completedActivities).toContain("g02_repair");
  await app.db.query("update curriculum_recordings set expires_at = $1 where id = $2", [new Date(0), replacement.json.id]);
  status = await user.view();
  expect(status.currentActivityId).toBe("r01_first");
  expect(status.completedActivities).toContain("g03_rephrase");
  expect(status.review).toBeNull();
  expect((await app.db.query("select audio from curriculum_recordings where id = $1", [replacement.json.id])).rows[0].audio).toBeNull();
});
