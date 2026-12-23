import { describe, expect, it } from "vitest";
import { stationAction, stationState, type StationEligibility } from "./path-state";

const locked: StationEligibility = {
  eligible: false, reason: "prerequisite_required", resumeExecutionId: null, completedExecutionId: null,
  canContinueUnassessed: false, station: { title: { fa: "درس", en: "Lesson" }, durationMinutes: { min: 1, max: 2 } },
};

describe("learning path actions", () => {
  it("keeps locked and unmapped lessons from starting", () => {
    expect(stationState(locked)).toBe("locked");
    expect(stationAction(locked)).toBeNull();
    expect(stationAction({ ...locked, eligible: true, station: null })).toBeNull();
  });

  it("uses only the entry modes authorized by the response", () => {
    expect(stationAction({ ...locked, eligible: true, reason: null })).toEqual({ entryMode: "placement_result" });
    expect(stationAction({ ...locked, canContinueUnassessed: true, reason: "placement_choice_required" }))
      .toEqual({ entryMode: "continue_unassessed" });
  });

  it("opens existing work for resume or review without submitting another start", () => {
    expect(stationState({ ...locked, completedExecutionId: "previous" })).toBe("completed");
    expect(stationAction({ ...locked, completedExecutionId: "previous" })).toEqual({ url: "/app/lesson-executions/previous" });
    expect(stationState({ ...locked, resumeExecutionId: "active", completedExecutionId: "previous" })).toBe("current");
    expect(stationAction({ ...locked, resumeExecutionId: "active", completedExecutionId: "previous" }))
      .toEqual({ url: "/app/lesson-executions/active" });
  });
});
