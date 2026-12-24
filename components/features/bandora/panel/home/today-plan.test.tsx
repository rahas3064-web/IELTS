/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { I18nProvider } from "@/src/i18n";
import type { FrameData } from "@/components/features/bandora/panel/shell/frame-context";
import { TodayPlan } from "@/components/features/bandora/panel/home/today-plan";

afterEach(cleanup);

type DetailedPlan = FrameData["planToday"] & NonNullable<FrameData["planDetails"]>;

function plan(tasks: DetailedPlan["tasks"], hasPlan = true): DetailedPlan {
  return { total: tasks.filter((task) => task.status !== "skipped").length, done: tasks.filter((task) => task.status === "done").length, hasPlan, tasks };
}

function draw(value: DetailedPlan) {
  return render(
    <I18nProvider locale="fa">
      <TodayPlan plan={value} />
    </I18nProvider>,
  );
}

describe("today's plan", () => {
  it("says there is no active plan without inventing a task", () => {
    draw(plan([], false));
    expect(screen.getByText("هنوز برنامه فعالی نداری.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("says today is empty when the week has a plan and no rows", () => {
    draw(plan([]));
    expect(screen.getByText("برای امروز کاری در برنامه نیست.")).toBeInTheDocument();
  });

  it("shows the stored title, skill, minutes, and status", () => {
    draw(plan([
      { id: "a", titleFa: "اول", titleEn: "First", skill: "writing", minutes: 10, status: "pending", sort: 0 },
      { id: "b", titleFa: "دوم", titleEn: "Second", skill: "reading", minutes: 8, status: "skipped", sort: 1 },
    ]));
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("اول");
    expect(items[0]).toHaveTextContent("نوشتن");
    expect(items[0]).toHaveTextContent("۱۰");
    expect(items[0]).toHaveTextContent("مانده");
    expect(items[1]).toHaveTextContent("رد شده");
    expect(screen.queryByText("First")).not.toBeInTheDocument();
  });
});
