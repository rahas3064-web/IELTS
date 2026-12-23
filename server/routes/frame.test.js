import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { insert, publishedItem } from "../../db/test-helpers.js";
import { addDays, tehranDay, tehranWeekStart } from "../core/tehran-time.js";
import { completedMockSection, completedPlacementSkill, completedPractice } from "../test-support/activity-fixtures.js";
import { createTestApp, freshPhone } from "../test-support/http-app.js";
import { recordActivity } from "../services/streak.js";

let t;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.resetLimits());

async function learner() {
  const device = t.client();
  const res = await t.signUp(device, freshPhone());
  await t.markReady(res.json.user.id);
  return { device, user: res.json.user };
}
const frame = (device) => device.request("GET", "/api/frame");
const today = () => tehranDay(t.clock.now());
const emptyWeek = () => {
  const start = tehranWeekStart(t.clock.now());
  return {
    start,
    today: today(),
    days: Array.from({ length: 7 }, (_, index) => ({ date: addDays(start, index), activities: [] })),
  };
};
async function profile(user, fields) {
  await t.db.query("delete from learner_profiles where user_id = $1", [user.id]);
  return insert(t.db, "learner_profiles", {
    user_id: user.id, exam_type: "academic", exam_date_precision: "unknown", daily_minutes: 30, study_days: "{0,1,2,3,4,5,6}",
    onboarding_completed_at: t.clock.now(), ...fields,
  });
}

async function studyPlan(user, { status = "active", weekStart = tehranWeekStart(t.clock.now()) } = {}) {
  return insert(t.db, "study_plans", { user_id: user.id, week_start: weekStart, phase: 1, inputs: "{}", status });
}
const task = (plan, day, fields = {}) =>
  insert(t.db, "plan_tasks", {
    plan_id: plan.id, day, original_day: day, skill: "reading", kind: "review", title_fa: "تمرین", title_en: "Practice", minutes: 20, ...fields,
  });

describe("GET /api/frame", () => {
  it("needs a session", async () => {
    expect((await frame(t.client())).status).toBe(401);
  });

  it("returns the documented zero state for a brand-new learner", async () => {
    const { device } = await learner();
    const res = await frame(device);
    expect(res.status).toBe(200);
    expect(res.json).toEqual({
      unreadCount: 0,
      streak: { current: 0, best: 0, activeToday: false },
      examCountdown: { days: null, date: null, precision: "unknown", past: false },
      planToday: { total: 0, done: 0, hasPlan: false, tasks: [] },
      dailyGoal: { done: 0, total: 3 },
      week: emptyWeek(),
      xp: null,
      latestBadge: null,
      badges: [],
      path: {
        mode: "start",
        chapters: [expect.objectContaining({ key: "c1", from: 5, to: 5.5, locked: false })],
      },
    });
  });

  it("counts unread notifications only", async () => {
    const { device, user } = await learner();
    await insert(t.db, "notifications", { user_id: user.id, kind: "info", title: "a", body: "b" });
    await insert(t.db, "notifications", { user_id: user.id, kind: "info", title: "a", body: "b" });
    await insert(t.db, "notifications", { user_id: user.id, kind: "info", title: "a", body: "b", read_at: new Date() });
    expect((await frame(device)).json.unreadCount).toBe(2);
  });

  it("shows the streak, forgives one inactive day, and drops current on the second", async () => {
    const { device, user } = await learner();
    await completedPractice(t.db, user.id, t.clock.now());
    await recordActivity(t.db, user.id, t.clock.now());
    expect((await frame(device)).json.streak).toEqual({ current: 1, best: 1, activeToday: true });
    t.clock.advance(24 * 3600);
    expect((await frame(device)).json.streak).toEqual({ current: 1, best: 1, activeToday: false });
    t.clock.advance(24 * 3600);
    expect((await frame(device)).json.streak).toEqual({ current: 1, best: 1, activeToday: false });
    t.clock.advance(24 * 3600);
    expect((await frame(device)).json.streak).toEqual({ current: 0, best: 1, activeToday: false });
  });

  it("derives the exam countdown in Tehran days", async () => {
    const { device, user } = await learner();
    const date = addDays(today(), 20);
    await profile(user, { exam_date: date, exam_date_precision: "exact" });
    expect((await frame(device)).json.examCountdown).toEqual({ days: 20, date, precision: "exact", past: false });
    t.clock.advance(21 * 24 * 3600); // stays inside the 30-day session
    expect((await frame(device)).json.examCountdown).toEqual({ days: null, date, precision: "exact", past: true });
  });

  it("reports an unknown exam date as unknown", async () => {
    const { device, user } = await learner();
    await profile(user, {});
    expect((await frame(device)).json.examCountdown).toEqual({ days: null, date: null, precision: "unknown", past: false });
  });

  it("summarises today's plan tasks (skipped ones do not count, other days and old plans are ignored)", async () => {
    const { device, user } = await learner();
    const old = await studyPlan(user, { status: "superseded" });
    const plan = await studyPlan(user);
    await task(old, today());
    await task(plan, today());
    await task(plan, today(), { status: "done", done_at: new Date() });
    await task(plan, today(), { status: "skipped" });
    await task(plan, addDays(today(), 1));
    const todayPlan = (await frame(device)).json.planToday;
    expect(todayPlan).toMatchObject({ total: 2, done: 1, hasPlan: true });
    expect(todayPlan.tasks.map((row) => row.status).sort()).toEqual(["done", "pending", "skipped"]);
    expect(todayPlan.tasks.some((row) => row.titleFa === "فردا")).toBe(false);
  });

  it("returns today's stored tasks in sort order and ignores other days, weeks, and plans", async () => {
    const { device, user } = await learner();
    const previous = await studyPlan(user, { weekStart: addDays(tehranWeekStart(t.clock.now()), -7) });
    const superseded = await studyPlan(user, { status: "superseded" });
    const plan = await studyPlan(user);
    await task(previous, today(), { title_fa: "هفته قبل", title_en: "Last week", sort: 0 });
    await task(superseded, today(), { title_fa: "قدیمی", title_en: "Old", sort: 0 });
    const later = await task(plan, today(), { title_fa: "دوم", title_en: "Second", sort: 2, minutes: 15, skill: "writing" });
    const first = await task(plan, today(), { title_fa: "اول", title_en: "First", sort: 0, status: "skipped", minutes: 8, skill: "listening" });
    await task(plan, addDays(today(), 1), { title_fa: "فردا", title_en: "Tomorrow", sort: 0 });
    await task(plan, addDays(today(), -1), { title_fa: "دیروز", title_en: "Yesterday", sort: 0 });
    const body = (await frame(device)).json.planToday;
    expect(body).toMatchObject({ total: 1, done: 0, hasPlan: true });
    expect(body.tasks).toEqual([
      { id: first.id, titleFa: "اول", titleEn: "First", skill: "listening", minutes: 8, status: "skipped", sort: 0 },
      { id: later.id, titleFa: "دوم", titleEn: "Second", skill: "writing", minutes: 15, status: "pending", sort: 2 },
    ]);
  });

  it("reports an active plan for this Tehran week even when today has no tasks", async () => {
    const { device, user } = await learner();
    await studyPlan(user);
    await task(await studyPlan(user, { weekStart: addDays(tehranWeekStart(t.clock.now()), -7) }), today());
    expect((await frame(device)).json.planToday).toMatchObject({ total: 0, done: 0, hasPlan: true, tasks: [] });
  });

  it("never mixes in another learner's data", async () => {
    const a = await learner();
    const b = await learner();
    await insert(t.db, "notifications", { user_id: b.user.id, kind: "info", title: "a", body: "b" });
    await completedPractice(t.db, b.user.id, t.clock.now());
    await recordActivity(t.db, b.user.id, t.clock.now());
    const plan = await studyPlan(b.user);
    await task(plan, today());
    const res = await frame(a.device);
    expect(res.json).toMatchObject({ unreadCount: 0, streak: { current: 0 }, planToday: { total: 0, done: 0 }, xp: null, latestBadge: null, badges: [] });
    expect(res.json.week.days.every((day) => day.activities.length === 0)).toBe(true);
  });

  it("returns seven Tehran days and only this learner's qualifying completions", async () => {
    const { device, user } = await learner();
    const other = await learner();
    const practice = await completedPractice(t.db, user.id, t.clock.now());
    const placement = await completedPlacementSkill(t.db, user.id, t.clock.now());
    const mock = await completedMockSection(t.db, user.id, t.clock.now());
    const node = (await t.db.query("select id, title_fa from path_nodes where kind = 'lesson' limit 1")).rows[0];
    await t.db.query(
      "insert into lesson_runs (user_id, node_id, stage, completed_at) values ($1, $2, 'review', $3)",
      [user.id, node.id, t.clock.now()],
    );
    await completedPractice(t.db, other.user.id, t.clock.now());
    const item = await publishedItem(t.db, { skill: "writing" });
    const blank = await insert(t.db, "practice_attempts", {
      user_id: user.id, kind: "mock_scoring", skill: "writing", status: "scoring_failed",
      started_at: t.clock.now(), completed_at: t.clock.now(),
    });
    await insert(t.db, "practice_answers", {
      attempt_id: blank.id, item_id: item.id, answer: JSON.stringify({ value: "   " }),
    });
    const answered = await insert(t.db, "practice_attempts", {
      user_id: user.id, kind: "mock_scoring", skill: "writing", status: "scoring_failed",
      started_at: t.clock.now(), completed_at: t.clock.now(),
    });
    await insert(t.db, "practice_answers", {
      attempt_id: answered.id, item_id: item.id, answer: JSON.stringify({ value: "A finished paragraph." }),
    });
    await insert(t.db, "practice_attempts", {
      user_id: user.id, kind: "mock_scoring", skill: "writing", started_at: t.clock.now(),
    });
    const body = (await frame(device)).json;
    expect(body.week.days).toHaveLength(7);
    const selected = body.week.days.find((day) => day.date === today());
    expect(selected.activities.map((row) => `${row.type}:${row.sourceId}`).sort()).toEqual([
      `lesson:${node.id}`,
      `mock_section:${mock.id}`,
      `placement_skill:${placement.id}`,
      `practice:${answered.id}`,
      `practice:${practice.id}`,
    ].sort());
    expect(selected.activities.find((row) => row.type === "lesson").titleFa).toBe(node.title_fa);
    expect(body.week.days.filter((day) => day.date !== today()).every((day) => day.activities.length === 0)).toBe(true);
    expect(body.xp).toBeNull();
    const theirs = (await frame(other.device)).json.week.days.find((day) => day.date === today());
    expect(theirs.activities).toHaveLength(1);
    expect(theirs.activities[0].sourceId).not.toBe(practice.id);
  });

  it("costs a single query on top of authentication (one round trip)", async () => {
    const { device } = await learner();
    await device.request("GET", "/api/me"); // warm up: a first request may also touch the session
    const original = t.db.query.bind(t.db);
    let calls = 0;
    t.db.query = (...args) => {
      calls += 1;
      return original(...args);
    };
    try {
      await device.request("GET", "/api/me");
      const meCalls = calls; // authentication + the one /api/me query
      calls = 0;
      await frame(device);
      expect(calls).toBe(meCalls);
    } finally {
      t.db.query = original;
    }
  });
});
