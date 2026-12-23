import { describe, expect, it } from "vitest";
import { quoteXp, XP_POLICY } from "./xp.js";

const active = {
  practice: { base: 10, bonus: { amount: 5, minBand: 7 } },
  lesson: { base: 8, bonus: null },
};

describe("quoteXp", () => {
  it("awards nothing while the live policy is unconfigured", () => {
    expect(quoteXp(XP_POLICY, { activityType: "lesson", hasSubmittedAnswer: true })).toBeNull();
    expect(quoteXp(XP_POLICY, { activityType: "practice", scoringFailed: false, hasSubmittedAnswer: true, band: 8 })).toBeNull();
  });

  it("gives base only for a scoring failure that has a real answer", () => {
    expect(quoteXp(active, {
      activityType: "practice", scoringFailed: true, hasSubmittedAnswer: true, band: 8,
    })).toEqual({ base: 10, bonus: 0, total: 10 });
  });

  it("gives nothing for a blank scoring failure", () => {
    expect(quoteXp(active, { activityType: "practice", scoringFailed: true, hasSubmittedAnswer: false })).toBeNull();
  });

  it("adds a bonus only when the persisted result meets the configured threshold", () => {
    expect(quoteXp(active, { activityType: "practice", hasSubmittedAnswer: true, band: 7 })).toEqual({ base: 10, bonus: 5, total: 15 });
    expect(quoteXp(active, { activityType: "practice", hasSubmittedAnswer: true, band: 6 })).toEqual({ base: 10, bonus: 0, total: 10 });
  });

  it("does not invent a bonus when the rule has no threshold", () => {
    expect(quoteXp(active, { activityType: "lesson", hasSubmittedAnswer: true, band: 9 })).toEqual({ base: 8, bonus: 0, total: 8 });
  });
});
