import { describe, expect, it, vi } from "vitest";
import { createAnswerQueue, countWords } from "./placement-answers";

describe("placement response saving", () => {
  it("serializes writes and saves the most recent text after a slower request", async () => {
    let finishFirst!: () => void;
    const first = new Promise<void>((resolve) => { finishFirst = resolve; });
    const send = vi.fn().mockReturnValueOnce(first).mockResolvedValue(undefined);
    const queue = createAnswerQueue({ question: "previous" }, send, () => undefined);
    queue.write("question", "first");
    queue.write("question", "intermediate");
    queue.write("question", "latest");
    expect(send.mock.calls).toEqual([["question", "first"]]);
    expect(queue.snapshot().question).toEqual({ value: "latest", saved: "previous", state: "pending" });
    finishFirst();
    await vi.waitFor(() => expect(queue.snapshot().question.saved).toBe("latest"));
    expect(send.mock.calls).toEqual([["question", "first"], ["question", "latest"]]);
    queue.close();
  });

  it("retains a failed draft and can save the latest answer when explicitly retried", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const queue = createAnswerQueue({ question: "previous" }, send, () => undefined);
    queue.write("question", "new", 250);
    queue.flush();
    await vi.waitFor(() => expect(queue.snapshot().question.state).toBe("failed"));
    expect(queue.snapshot().question.saved).toBe("previous");
    queue.retry();
    await vi.waitFor(() => expect(queue.snapshot().question.state).toBe("saved"));
    expect(queue.snapshot().question.saved).toBe("new");
    queue.close();
  });

  it("counts a plain response with multiline whitespace", () => {
    expect(countWords(" one   two\nthree ")).toBe(3);
    expect(countWords(" \t ")).toBe(0);
  });
});
