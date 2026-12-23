type Copy = { fa: string; en: string };

export type StationEligibility = {
  eligible: boolean;
  reason: string | null;
  resumeExecutionId: string | null;
  completedExecutionId: string | null;
  canContinueUnassessed: boolean;
  station: { title: Copy; durationMinutes: { min: number; max: number } } | null;
};

export function stationState(data: StationEligibility) {
  if (data.resumeExecutionId) return "current";
  if (data.completedExecutionId) return "completed";
  if (data.eligible || data.canContinueUnassessed) return "available";
  return "locked";
}

export function stationAction(data: StationEligibility): { url: string } | { entryMode: "continue_unassessed" | "placement_result" } | null {
  const execution = data.resumeExecutionId ?? data.completedExecutionId;
  if (execution) return { url: "/app/lesson-executions/" + encodeURIComponent(execution) } as const;
  if (!data.station || stationState(data) !== "available") return null;
  return { entryMode: data.canContinueUnassessed ? "continue_unassessed" : "placement_result" } as const;
}
