export type PreviewNode = { id: string; state: string };

/** Seeded chapter 2 marks nodes done before the learner earns them. Progress there is not distinguishable, so those checks stay off. */
export function earnedDone(mode: "start" | "plan" | "mid", state: string): boolean {
  return state === "done" && mode !== "mid";
}

/** The next stations from the open node, at most `limit`. Earlier done nodes are history, not the preview. */
export function previewNodes<T extends PreviewNode>(nodes: readonly T[], limit = 3): T[] {
  const current = nodes.findIndex((node) => node.state === "current");
  const start = current === -1 ? 0 : current;
  return nodes.slice(start, start + limit);
}

const PATH_WAVE = [0, -1, -2, -1, 0, 1, 2, 1] as const;

/** Horizontal slot for a station. 0 is the center; the sign flips with writing direction in CSS. */
export function pathSlot(index: number): number {
  return PATH_WAVE[index % PATH_WAVE.length];
}

export function hasExamSignal(countdown: { days: number | null; date: string | null; precision: string | null; past?: boolean }): boolean {
  return countdown.precision !== null || countdown.date !== null || countdown.days !== null || countdown.past === true;
}
