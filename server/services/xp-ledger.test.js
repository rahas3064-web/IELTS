import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigratedDb } from "../../db/test-helpers.js";
import { newLearner } from "../test-support/activity-fixtures.js";
import { considerBadges } from "./badges.js";
import { awardXp, xpBalance } from "./xp.js";

let db;
beforeAll(async () => {
  db = await createMigratedDb();
});
afterAll(() => db.close());

const policy = { practice: { base: 10, bonus: { amount: 4, minBand: 7 } } };
const source = "11111111-1111-4111-8111-111111111111";

describe("xp ledger", () => {
  it("writes nothing for the live unconfigured policy, including a finished practice", async () => {
    const user = await newLearner(db);
    expect(await awardXp(db, {
      userId: user.id, activityType: "practice", sourceId: source, hasSubmittedAnswer: true, band: 8,
    })).toBeNull();
    expect(await xpBalance(db, user.id)).toBeNull();
  });

  it("records one row per source and sums the balance", async () => {
    const user = await newLearner(db);
    const first = "22222222-2222-4222-8222-222222222222";
    const second = "33333333-3333-4333-8333-333333333333";
    await awardXp(db, { userId: user.id, activityType: "practice", sourceId: first, hasSubmittedAnswer: true, band: 7 }, policy);
    await awardXp(db, { userId: user.id, activityType: "practice", sourceId: first, hasSubmittedAnswer: true, band: 7 }, policy);
    await awardXp(db, { userId: user.id, activityType: "practice", sourceId: second, hasSubmittedAnswer: true, band: 5 }, policy);
    const rows = await db.query("select count(*)::int as n from xp_ledger where user_id = $1", [user.id]);
    expect(rows.rows[0].n).toBe(2);
    expect(await xpBalance(db, user.id)).toEqual({ total: 24 });
  });

  it("does not award login-like or blank failed attempts", async () => {
    const user = await newLearner(db);
    expect(await awardXp(db, {
      userId: user.id, activityType: "practice", sourceId: "44444444-4444-4444-8444-444444444444",
      scoringFailed: true, hasSubmittedAnswer: false,
    }, policy)).toBeNull();
    expect(await xpBalance(db, user.id)).toBeNull();
  });
});

describe("badge unlocks", () => {
  it("unlocks nothing while no criterion is configured", async () => {
    const user = await newLearner(db);
    expect(await considerBadges(db, {
      userId: user.id, activityType: "lesson", sourceId: "55555555-5555-4555-8555-555555555555",
    })).toEqual([]);
    const rows = await db.query("select count(*)::int as n from badge_unlocks where user_id = $1", [user.id]);
    expect(rows.rows[0].n).toBe(0);
  });

  it("unlocks an active definition once, from the triggering source", async () => {
    const user = await newLearner(db);
    const sourceId = "66666666-6666-4666-8666-666666666666";
    await db.query(
      `insert into badge_definitions (key, category, title_fa, title_en, active)
       values ('first-lesson', 'chapter', 'اولین درس', 'First lesson', true)`,
    );
    const criterion = [{
      key: "first-lesson",
      match: (event) => (event.activityType === "lesson" ? { sourceType: "lesson", sourceId: event.sourceId } : null),
    }];
    expect(await considerBadges(db, { userId: user.id, activityType: "lesson", sourceId }, criterion)).toHaveLength(1);
    expect(await considerBadges(db, { userId: user.id, activityType: "lesson", sourceId }, criterion)).toEqual([]);
    const rows = await db.query(
      `select u.source_type, u.source_id, u.unlocked_at from badge_unlocks u
       join badge_definitions d on d.id = u.badge_id
       where u.user_id = $1 and d.key = 'first-lesson'`,
      [user.id],
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].source_id).toBe(sourceId);
    expect(rows.rows[0].unlocked_at).toBeTruthy();
  });
});
