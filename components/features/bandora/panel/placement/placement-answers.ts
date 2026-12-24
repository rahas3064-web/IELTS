export type Answer = { value: string; saved: string; state: "saved" | "pending" | "failed" };

/** Serialize writes per question and coalesce drafts while a write is in flight. */
export function createAnswerQueue(
  initial: Record<string, string>,
  send: (id: string, value: string) => Promise<unknown>,
  changed: (answers: Record<string, Answer>) => void,
) {
  const answers: Record<string, Answer> = Object.fromEntries(
    Object.entries(initial).map(([id, value]) => [id, { value, saved: value, state: "saved" }]),
  );
  const inFlight = new Set<string>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let closed = false;

  function set(id: string, answer: Answer) {
    answers[id] = answer;
    changed({ ...answers });
  }

  async function flush(id: string) {
    if (closed || inFlight.has(id) || !answers[id]) return;
    clearTimeout(timers.get(id));
    timers.delete(id);
    inFlight.add(id);
    try {
      while (!closed && answers[id].state === "pending") {
        const { value } = answers[id];
        try {
          await send(id, value);
        } catch {
          if (!closed) set(id, { ...answers[id], state: "failed" });
          break;
        }
        if (!closed) {
          const latest = answers[id].value;
          set(id, { value: latest, saved: value, state: latest === value ? "saved" : "pending" });
        }
      }
    } finally {
      inFlight.delete(id);
    }
  }

  return {
    write(id: string, value: string, debounce = 0) {
      if (closed || !answers[id]) return;
      clearTimeout(timers.get(id));
      timers.delete(id);
      set(id, { ...answers[id], value, state: "pending" });
      if (debounce && !inFlight.has(id)) timers.set(id, setTimeout(() => void flush(id), debounce));
      else void flush(id);
    },
    flush() { for (const id of timers.keys()) void flush(id); },
    retry() {
      for (const [id, answer] of Object.entries(answers)) {
        if (answer.state !== "failed") continue;
        set(id, { ...answer, state: "pending" });
        void flush(id);
      }
    },
    snapshot() { return { ...answers }; },
    close() {
      closed = true;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    },
  };
}

export function countWords(value: string) {
  return value.trim().match(/\S+/g)?.length ?? 0;
}
