/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/src/i18n";
import { PlacementResultPage } from "@/components/features/bandora/panel/placement/result-page";

const { getResult } = vi.hoisted(() => ({ getResult: vi.fn() }));

vi.mock("@/src/lib/api-client", () => ({
  api: { get: (...args: unknown[]) => getResult(...args), post: vi.fn() },
}));

const withheld = {
  overall: 5.5,
  target: 6.5,
  gap: 1,
  examDate: null,
  daysLeft: null,
  skills: [
    { skill: "listening", band: null, bandEstimate: "unavailable", correctCount: 8, rawScore: 8, maxScore: 10, note: "strength" },
    { skill: "reading", band: null, bandEstimate: "unavailable", correctCount: 3, rawScore: 3, maxScore: 4, note: "steady" },
    { skill: "writing", band: 5, bandEstimate: "shown", correctCount: null, rawScore: null, maxScore: null, note: "weak" },
    { skill: "speaking", band: 5.5, bandEstimate: "shown", correctCount: null, rawScore: null, maxScore: null, note: "steady" },
  ],
};

const complete = {
  overall: 5.5,
  target: 6.5,
  gap: 1,
  examDate: null,
  daysLeft: null,
  skills: [
    { skill: "listening", band: 6, bandEstimate: "shown", note: "strength" },
    { skill: "reading", band: 5.5, bandEstimate: "shown", note: "steady" },
    { skill: "writing", band: 5, bandEstimate: "shown", note: "weak" },
    { skill: "speaking", band: 5.5, bandEstimate: "shown", note: "steady" },
  ],
};

afterEach(cleanup);

function draw() {
  return render(
    <I18nProvider locale="fa">
      <MemoryRouter>
        <PlacementResultPage />
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe("placement result listening and reading", () => {
  it("shows raw counts instead of a listening or reading band and hides the overall", async () => {
    getResult.mockResolvedValue(withheld);
    const view = draw();
    const withheldBands = await screen.findAllByText("نمرهٔ تخمینی در دسترس نیست");
    expect(withheldBands).toHaveLength(2);
    expect(screen.getByText("۸ پاسخ درست · نمره خام ۸ از ۱۰")).toBeInTheDocument();
    expect(screen.getByText("۳ پاسخ درست · نمره خام ۳ از ۴")).toBeInTheDocument();
    expect(view.container.querySelector(".bd-result__overall")).toBeNull();
    expect(screen.queryByText(/نمره مانده/)).not.toBeInTheDocument();
    expect(screen.queryByText("۶٫۰")).not.toBeInTheDocument();
    expect(screen.queryByText("۶.۰")).not.toBeInTheDocument();
    const notes = screen.getByText(/نمره‌های رایتینگ و اسپیکینگ/);
    expect(notes).toHaveTextContent("۵٫۰");
    expect(notes).toHaveTextContent("۵٫۵");
    expect(screen.getByText(/ضعف‌ها/)).toHaveTextContent("نوشتن");
    expect(screen.getByText(/قوت‌ها/)).not.toHaveTextContent("شنیدن");
  });

  it("shows the stored overall when every skill band can be shown", async () => {
    getResult.mockResolvedValue(complete);
    const view = draw();
    expect(await screen.findByText("۶٫۰")).toBeInTheDocument();
    expect(view.container.querySelector(".bd-result__overall")).toHaveTextContent("۵٫۵");
    expect(screen.getByText(/یک نمره مانده/)).toBeInTheDocument();
    const notes = screen.getByText(/نمره‌های رایتینگ و اسپیکینگ/);
    expect(notes).toHaveTextContent("۵٫۰");
    expect(notes).toHaveTextContent("۵٫۵");
  });
});

  it("explains an incomplete result without drawing zero bars for unassessed skills", async () => {
    getResult.mockResolvedValue({
      ...withheld, overall: null, gap: null,
      skills: withheld.skills.map((row) => row.skill === "writing" || row.skill === "speaking"
        ? { ...row, band: null, note: "missing" } : row),
    });
    const view = draw();
    expect(await screen.findByText("نتیجهٔ تعیین سطح کامل نیست")).toBeInTheDocument();
    expect(screen.getByText("نمرهٔ هدف:")).toHaveTextContent("۶٫۵");
    expect(view.container.querySelectorAll(".bd-result__track")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "ساخت برنامهٔ اولیه" })).toBeVisible();
  });
