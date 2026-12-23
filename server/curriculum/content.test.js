import { describe, expect, it } from "vitest";
import { lessonContentHash, validateLessonContent } from "./content.js";
import { speakingDraft } from "./speaking-draft.js";

describe("LessonContentV1", () => {
  it("validates the bilingual draft and hashes independent of object key order", () => {
    expect(validateLessonContent(speakingDraft)).toBe(speakingDraft);
    expect(lessonContentHash(Object.fromEntries(Object.entries(speakingDraft).reverse())))
      .toBe(lessonContentHash(speakingDraft));
  });

  it.each([
    ["duplicate IDs", (draft) => draft.activities.push(draft.activities[0])],
    ["dangling activity", (draft) => draft.steps[0].activities.push("missing")],
    ["bad answer key", (draft) => { draft.activities[0].correctOptionId = "missing"; }],
    ["different recording prompts", (draft) => { draft.activities.find((item) => item.id === "r02_repeat").questionId = "q02"; }],
    ["missing required audio", (draft) => { draft.assets.pop(); }],
    ["missing exam applicability", (draft) => { draft.examTypes.pop(); }],
    ["out-of-order stages", (draft) => { draft.steps.reverse(); }],
  ])("rejects %s", (_label, damage) => {
    const invalid = structuredClone(speakingDraft);
    damage(invalid);
    expect(() => validateLessonContent(invalid)).toThrow();
  });

  it("refuses publication validation while approved audio metadata is pending", () => {
    expect(() => validateLessonContent(speakingDraft, { published: true })).toThrow(/audio asset/);
  });
});
