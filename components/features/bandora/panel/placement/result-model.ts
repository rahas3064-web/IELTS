export const reportSkills = ["listening", "reading", "writing", "speaking"] as const;
export type ReportSkill = (typeof reportSkills)[number];
export type SkillEvidence = {
  skill: ReportSkill;
  band: number | null;
  bandEstimate?: "shown" | "unavailable";
  unanswered?: number | null;
  rawScore?: number | null;
  maxScore?: number | null;
  note?: "strength" | "weak" | "steady" | "missing";
};
export type PlacementReport = {
  familiarization?: boolean;
  overall: number | null;
  target: number | null;
  gap: number | null;
  examDate: string | null;
  daysLeft: number | null;
  skills: SkillEvidence[];
};

function isBand(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 9 && Number.isInteger(value * 2);
}

export function preparePlacementReport(result: PlacementReport) {
  const skills = reportSkills.map((skill) => {
    const entry = result.skills.find((row) => row.skill === skill);
    const band = entry?.bandEstimate === "shown" && isBand(entry.band) ? entry.band : null;
    const raw = entry?.rawScore;
    const max = entry?.maxScore;
    const counts = (skill === "listening" || skill === "reading") && typeof raw === "number" && typeof max === "number"
      && Number.isInteger(raw) && Number.isInteger(max) && raw >= 0 && max > 0 && raw <= max
      ? { raw, max } : null;
    return { skill, band, counts, unanswered: entry?.unanswered, note: band != null ? entry?.note : undefined };
  });
  const missing = skills.filter(({ band }) => band == null).map(({ skill }) => skill);
  const overall = missing.length === 0 && isBand(result.overall) ? result.overall : null;
  const target = isBand(result.target) ? result.target : null;
  const gap = overall != null && target != null && typeof result.gap === "number" && Number.isFinite(result.gap)
    ? result.gap : null;
  return { skills, missing, overall, target, gap };
}

export function placementExamDate(value: string | null, locale: "fa" | "en") {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T12:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", {
    timeZone: "Asia/Tehran", dateStyle: "long",
  }).format(date);
}
