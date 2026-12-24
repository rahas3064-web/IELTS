import { describe, expect, it } from "vitest";
import { placementExamDate, preparePlacementReport, reportSkills, type PlacementReport } from "./result-model";

const all: PlacementReport = {
  overall: 6, target: 7, gap: 1, examDate: "2027-03-06", daysLeft: 50,
  skills: reportSkills.map((skill) => ({ skill, band: 6, bandEstimate: "shown" })),
};

describe("placement report evidence", () => {
  it("uses the supplied estimate and gap when all four skills are supported", () => {
    expect(preparePlacementReport(all)).toMatchObject({ overall: 6, gap: 1, target: 7, missing: [] });
  });

  it("keeps a genuine zero count and hides an unsupported listening band", () => {
    const report = preparePlacementReport({ ...all, skills: [
      { skill: "listening", band: 8, bandEstimate: "unavailable", rawScore: 0, maxScore: 2 },
      ...all.skills.slice(1),
    ] });
    expect(report).toMatchObject({ overall: null, target: 7, gap: null, missing: ["listening"] });
    expect(report.skills[0]).toMatchObject({ band: null, counts: { raw: 0, max: 2 } });
  });

  it("does not interpret legacy or missing bands, or a gap without a target", () => {
    const report = preparePlacementReport({ ...all, target: null, skills: [
      { skill: "reading", band: 8, rawScore: 3, maxScore: 2 },
    ] });
    expect(report).toMatchObject({ overall: null, target: null, gap: null, missing: reportSkills });
    expect(report.skills[1]).toMatchObject({ band: null, counts: null });
    expect(preparePlacementReport({ ...all, target: null }).gap).toBeNull();
  });

  it("formats only a valid saved date", () => {
    expect(placementExamDate(null, "fa")).toBeNull();
    expect(placementExamDate("2027-02-31", "en")).toBeNull();
    expect(placementExamDate("2027-03-06", "en")).toBe("6 March 2027");
  });
});
