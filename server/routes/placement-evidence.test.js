import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestApp, freshPhone } from "../test-support/http-app.js";

const { score } = vi.hoisted(() => ({ score: vi.fn(async () => ({ band: 6 })) }));
vi.mock("../avalai.js", async (original) => ({ ...await original(), scoreCriteria: score }));
let t;
beforeAll(async () => { t = await createTestApp(); });
afterAll(() => t.close());

it("does not score a recording marker as a spoken answer", async () => {
  const device = t.client();
  const signed = await t.signUp(device, freshPhone());
  const userId = signed.json.user.id;
  await t.db.query("insert into learner_profiles (user_id, exam_type, exam_date_precision, daily_minutes, study_days, onboarding_completed_at) values ($1,'academic','unknown',30,'{6}',now())", [userId]);
  await t.markReady(userId);
  const started = await device.request("POST", "/api/placement/attempts", { body: { mode: "quick" } });
  expect(started.status).toBe(201);
  const base = "/api/placement/attempts/" + started.json.attemptId + "/skills/speaking";
  expect((await device.request("POST", base + "/start")).status).toBe(200);
  const paper = await device.request("GET", base);
  expect((await device.request("PUT", base + "/answers", { body: { itemId: paper.json.items[0].id, value: "recorded" } })).status).toBe(200);
  const complete = await device.request("POST", base + "/complete");
  expect(complete.status).toBe(200);
  expect(complete.json.band).toBeNull();
  expect(score).not.toHaveBeenCalled();
});
