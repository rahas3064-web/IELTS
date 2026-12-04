import { describe, expect, it } from "vitest";
import { earnedDone, hasExamSignal, pathSlot, previewNodes } from "@/components/features/bandora/panel/home/path-preview";

describe("home path preview", () => {
  const nodes = [
    { id: "a", state: "done" },
    { id: "b", state: "done" },
    { id: "c", state: "current" },
    { id: "d", state: "locked" },
    { id: "e", state: "locked" },
  ];

  it("starts the preview at the current station and keeps three", () => {
    expect(previewNodes(nodes).map((node) => node.id)).toEqual(["c", "d", "e"]);
  });

  it("does not treat seeded mid-path done states as earned", () => {
    expect(earnedDone("mid", "done")).toBe(false);
    expect(earnedDone("plan", "done")).toBe(true);
    expect(earnedDone("start", "done")).toBe(true);
  });

  it("snakes stations around the center", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(pathSlot)).toEqual([0, -1, -2, -1, 0, 1, 2, 1, 0]);
  });

  it("shows the exam line only when a date signal was saved", () => {
    expect(hasExamSignal({ days: null, date: null, precision: null })).toBe(false);
    expect(hasExamSignal({ days: null, date: null, precision: "unknown" })).toBe(true);
    expect(hasExamSignal({ days: 4, date: "2026-12-01", precision: "exact" })).toBe(true);
  });
});
