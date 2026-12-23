import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { insert, newPlacementVersion, newUser } from "../../db/test-helpers.js";
import { createSessionService } from "../auth/sessions.js";
import { createTestApp, TEST_SECRETS } from "../test-support/http-app.js";
import { lessonContentHash, seedSpeakingDraft, validateLessonContent } from "../curriculum/content.js";
import { pilotFlags, startPilot } from "../curriculum/pilot.js";
import { PILOT_STATION, speakingDraft } from "../curriculum/speaking-draft.js";

const ids = Array.from({ length: 20 }, () => randomUUID());
const station = `/api/path/stations/${PILOT_STATION}`;
let testApp;
let draft;
let pathId;
let versionId;
let nextUser = 0;

async function learner(exam = "academic", inCohort = true) {
  const id = inCohort ? ids[nextUser++] : randomUUID();
  await newUser(testApp.db, { id });
  await testApp.markReady(id);
  await testApp.db.query("update learner_profiles set exam_type = $2 where user_id = $1", [id, exam]);
  const session = await createSessionService({
    db: testApp.db, secret: TEST_SECRETS.SESSION_SECRET, now: testApp.clock.now,
  }).start({ userId: id });
  const device = testApp.client();
  device.jar.set("bd_session", session.cookieValue);
  return { id, exam, device };
}

async function assessment(user, { exam = user.exam, band = 5, trusted = true, when = testApp.clock.now() } = {}) {
  const db = testApp.db;
  const version = await newPlacementVersion(db, { status: "published", reviewed_at: when, exam_type: exam });
  const attempt = await insert(db, "placement_attempts", {
    user_id: user.id, version_id: version.id, status: "completed", completed_at: when, overall_band: 8,
  });
  if (band !== null) {
    const skill = await insert(db, "placement_skill_attempts", {
      attempt_id: attempt.id, skill: "speaking", status: "completed",
      started_at: when, deadline_at: when, completed_at: when, band,
    });
    if (trusted) await insert(db, "curriculum_speaking_evidence", {
      skill_attempt_id: skill.id, source: "reviewed_audio", assessment_version: "synthetic-v1", verified_at: when, band,
    });
  }
  return attempt.id;
}

function start(user, entryMode = "placement_result", key = randomUUID(), origin) {
  return user.device.request("POST", `${station}/start`, {
    body: { entryMode }, headers: { "Idempotency-Key": key }, origin,
  });
}

beforeAll(async () => {
  testApp = await createTestApp({ config: { SPEAKING_PILOT: "true", SPEAKING_PILOT_USER_IDS: ids.join(",") } });
  const db = testApp.db;
  await seedSpeakingDraft(db);
  await seedSpeakingDraft(db);
  draft = (await db.query("select * from curriculum_lesson_versions")).rows[0];
  pathId = (await db.query("select id from curriculum_path_versions")).rows[0].id;
  await expect(db.query("update curriculum_lesson_versions set published_at = now() where id = $1", [draft.id]))
    .rejects.toThrow(/audio/);
  // Synthetic approved metadata only. No audio is produced, uploaded or published outside this in-memory DB.
  const content = structuredClone(speakingDraft);
  content.contentVersion = 2;
  for (const asset of content.assets) {
    asset.mime = "audio/wav";
    asset.checksum = "a".repeat(64);
  }
  validateLessonContent(content, { published: true });
  const version = await insert(db, "curriculum_lesson_versions", {
    lesson_key: content.lessonKey, version: 2, content: JSON.stringify(content), content_hash: lessonContentHash(content),
  });
  versionId = version.id;
  for (const asset of content.assets) {
    const media = await insert(db, "media_assets", {
      kind: "audio", mime: asset.mime, storage_key: `synthetic/${asset.id}`, bytes: 1,
    });
    await insert(db, "curriculum_lesson_assets", {
      lesson_version_id: versionId, asset_key: asset.id, media_id: media.id, checksum: asset.checksum, approved_at: testApp.clock.now(),
    });
  }
  await db.query("update curriculum_lesson_versions set published_at = now() where id = $1", [versionId]);
  await db.query("update curriculum_station_mappings set lesson_version_id = $1", [versionId]);
  await db.query("update curriculum_path_versions set released = true where id = $1", [pathId]);
});
afterAll(async () => { await testApp?.close(); });

describe("curriculum foundation", () => {
  it("keeps the original bilingual lesson as a draft and published content and audio bindings immutable", async () => {
    expect(draft.published_at).toBeNull();
    expect(draft.content).toEqual(speakingDraft);
    await expect(testApp.db.query("update curriculum_lesson_versions set content = '{}' where id = $1", [versionId])).rejects.toThrow(/immutable/);
    await expect(testApp.db.query("delete from curriculum_lesson_versions where id = $1", [versionId])).rejects.toThrow(/immutable/);
    await expect(testApp.db.query("delete from curriculum_lesson_assets where lesson_version_id = $1", [versionId])).rejects.toThrow(/immutable/);
  });

  it.each([
    ["academic", 5, true, "assessed_in_range", null, true],
    ["general", 5.5, true, "assessed_in_range", null, true],
    ["academic", 6, true, "assessed_revision", null, false],
    ["academic", 4.5, true, null, "below_range", false],
    ["academic", 5, false, "unassessed_missing_speaking", null, false],
    ["academic", null, false, "unassessed_missing_speaking", null, false],
  ])("applies %s Speaking Band %s with trusted evidence=%s", async (exam, band, trusted, entryStatus, reason, recommended) => {
    const user = await learner(exam);
    const assessmentId = await assessment(user, { band, trusted });
    const response = await user.device.request("GET", `${station}/eligibility`);
    expect(response.status).toBe(200);
    expect(response.json).toMatchObject({ eligible: !reason, entryStatus, reason, recommended, assignedStationKey: recommended ? PILOT_STATION : null });
    const result = await start(user);
    expect(result.status).toBe(reason ? 409 : 201);
    if (!reason) {
      const { rows } = await testApp.db.query("select * from curriculum_executions where id = $1", [result.json.executionId]);
      expect(rows[0]).toMatchObject({ assessment_id: trusted ? assessmentId : null, exam_type: exam, entry_policy_version: 2 });
    }
  });

  it("selects the latest compatible attempt by completion time and ignores newer wrong-exam attempts", async () => {
    const user = await learner();
    const now = testApp.clock.now().getTime();
    await assessment(user, { band: 4, when: new Date(now - 3000) });
    const winner = await assessment(user, { band: 5.5, when: new Date(now - 1000) });
    await assessment(user, { band: 3, trusted: false, when: new Date(now - 2000) });
    await assessment(user, { exam: "general", band: 8 });
    const result = await start(user);
    expect(result.status).toBe(201);
    const { rows } = await testApp.db.query("select assessment_id from curriculum_executions where id = $1", [result.json.executionId]);
    expect(rows[0].assessment_id).toBe(winner);
  });

  it.each([null, 3])("does not revive an older Speaking result when the latest compatible attempt has band %s without trusted evidence", async (band) => {
    const user = await learner();
    const now = testApp.clock.now().getTime();
    const older = await assessment(user, { band: 5, when: new Date(now - 1000) });
    await assessment(user, { band, trusted: false });
    const result = await start(user);
    expect(result.status).toBe(201);
    expect(result.json.entryStatus).toBe("unassessed_missing_speaking");
    const { rows } = await testApp.db.query("select id from placement_attempts where id = $1", [older]);
    expect(rows).toEqual([{ id: older }]);
  });

  it("requires explicit skip, deduplicates concurrent starts, and exposes only owned public metadata", async () => {
    const user = await learner();
    expect((await user.device.request("GET", `${station}/eligibility`)).json.reason).toBe("placement_choice_required");
    expect((await start(user)).json.error.details.reason).toBe("placement_choice_required");
    expect((await start(user, "continue_unassessed", randomUUID(), "http://untrusted.invalid")).status).toBe(403);
    const key = randomUUID();
    const responses = await Promise.all([start(user, "continue_unassessed", key), start(user, "continue_unassessed", key), start(user, "continue_unassessed")]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(responses.map((response) => response.json.executionId)).size).toBe(1);
    const executionId = responses[0].json.executionId;
    expect((await start(user, "placement_result", key)).json.error.details.reason).toBe("request_key_conflict");
    const view = await user.device.request("GET", `/api/lesson-executions/${executionId}`);
    expect(view.json).toMatchObject({ entryStatus: "unassessed_skipped", currentStepId: "intro", lessonVersionId: versionId });
    expect(view.text).not.toMatch(/correctOptionId|storage_key|assessment_id|user_id/);
    expect((await (await learner()).device.request("GET", `/api/lesson-executions/${executionId}`)).status).toBe(404);
    expect((await testApp.client().request("GET", `${station}/eligibility`)).status).toBe(401);
    expect((await (await learner("academic", false)).device.request("GET", `${station}/eligibility`)).status).toBe(404);
    expect(pilotFlags()).toMatchObject({ speakingPilot: false, speakingPilotExternalFeedback: false });
    expect(pilotFlags({ SPEAKING_PILOT_EXTERNAL_FEEDBACK: "true" }).speakingPilotExternalFeedback).toBe(false);
    const disabled = await startPilot(testApp.db, {
      userId: user.id, stationKey: PILOT_STATION, flags: pilotFlags(), now: testApp.clock.now(),
      entryMode: "continue_unassessed", requestKey: key,
    });
    expect(disabled).toEqual({ reason: "pilot_unavailable" });
    expect((await user.device.request("GET", `/api/lesson-executions/${executionId}`)).status).toBe(200);
    await expect(testApp.db.query("update curriculum_executions set lesson_version_id = $1 where id = $2", [draft.id, executionId]))
      .rejects.toThrow(/immutable/);
  });

  it("rejects missing, unpublished and incompatible mappings without falling back", async () => {
    const user = await learner();
    const db = testApp.db;
    const selector = "where path_version_id = $1 and exam_type = 'academic' and entry_variant = 'unassessed'";
    await db.query(`update curriculum_station_mappings set lesson_version_id = $2 ${selector}`, [pathId, draft.id]);
    expect((await start(user, "continue_unassessed")).json.error.details.reason).toBe("lesson_unpublished");
    await db.query("update curriculum_lessons set skill = 'writing' where key = $1", [speakingDraft.lessonKey]);
    try {
      expect((await start(user, "continue_unassessed")).json.error.details.reason).toBe("mapping_incompatible");
    } finally {
      await db.query("update curriculum_lessons set skill = 'speaking' where key = $1", [speakingDraft.lessonKey]);
    }
    await db.query(`delete from curriculum_station_mappings ${selector}`, [pathId]);
    try {
      expect((await start(user, "continue_unassessed")).json.error.details.reason).toBe("mapping_missing");
    } finally {
      await insert(db, "curriculum_station_mappings", { path_version_id: pathId, station_key: PILOT_STATION, exam_type: "academic", entry_variant: "unassessed", lesson_version_id: versionId });
    }
  });

  it("enforces entitlement and earlier unique prerequisites without crediting legacy completion", async () => {
    const user = await learner();
    const db = testApp.db;
    const { rows: nodes } = await db.query("select id, demo_state from path_nodes where chapter_key = 'c1' and sort = 1");
    const legacy = nodes[0];
    await insert(db, "path_node_progress", { user_id: user.id, node_id: legacy.id, state: "done" });
    await insert(db, "lesson_runs", { user_id: user.id, node_id: legacy.id, stage: "review", completed_at: testApp.clock.now() });
    await db.query("update curriculum_path_stations set entitlement_tier = 'premium' where station_key = $1", [PILOT_STATION]);
    try {
      expect((await start(user, "continue_unassessed")).status).toBe(403);
    } finally {
      await db.query("update curriculum_path_stations set entitlement_tier = 'free' where station_key = $1", [PILOT_STATION]);
    }
    const prior = "station.synthetic.prior";
    await insert(db, "curriculum_stations", { key: prior, skill: "speaking", title_fa: "نمونه", title_en: "Synthetic" });
    // The pilot is first in its own path. Exercise the graph on a synthetic version with a predecessor.
    const alt = await insert(db, "curriculum_path_versions", { curriculum_key: "bandora.ielts", version: 2 });
    for (const [stationKey, position] of [[prior, 1], [PILOT_STATION, 2]]) {
      await insert(db, "curriculum_path_stations", { path_version_id: alt.id, station_key: stationKey, position });
    }
    const edge = { path_version_id: alt.id, station_key: PILOT_STATION, requires_station_key: prior };
    await insert(db, "curriculum_prerequisites", edge);
    await expect(insert(db, "curriculum_prerequisites", edge)).rejects.toThrow(/duplicate/);
    await expect(insert(db, "curriculum_prerequisites", { ...edge, station_key: prior, requires_station_key: PILOT_STATION })).rejects.toThrow(/precede/);
    await db.query("update curriculum_path_versions set released = false where id = $1", [pathId]);
    await db.query("update curriculum_path_versions set released = true where id = $1", [alt.id]);
    try {
      expect((await start(user, "continue_unassessed")).json.error.details.reason).toBe("prerequisite_required");
      expect((await db.query("select demo_state from path_nodes where id = $1", [legacy.id])).rows[0].demo_state).toBe(legacy.demo_state);
      expect((await db.query("select state from path_node_progress where user_id = $1", [user.id])).rows[0].state).toBe("done");
      expect((await db.query("select completed_at from lesson_runs where user_id = $1", [user.id])).rows[0].completed_at).toBeTruthy();
      expect((await db.query("select count(*)::int as n from curriculum_executions where user_id = $1", [user.id])).rows[0].n).toBe(0);
    } finally {
      await db.query("update curriculum_path_versions set released = false where id = $1", [alt.id]);
      await db.query("update curriculum_path_versions set released = true where id = $1", [pathId]);
    }
  });
});
