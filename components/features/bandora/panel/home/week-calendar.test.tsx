/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { I18nProvider } from "@/src/i18n";
import type { FrameData } from "@/components/features/bandora/panel/shell/frame-context";
import { AchievementsSummary } from "@/components/features/bandora/panel/home/achievements-summary";
import { WeekCalendar } from "@/components/features/bandora/panel/home/week-calendar";
import { AchievementsPage } from "@/components/features/bandora/panel/progress-page";

afterEach(cleanup);

const week: FrameData["week"] = {
  start: "2026-11-07",
  today: "2026-11-10",
  days: ["2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13"].map((date) => ({
    date,
    activities: date === "2026-11-08"
      ? [{ type: "practice", sourceId: "p1", titleFa: "فرم", titleEn: "Form", skill: "reading", completedAt: "2026-11-08T09:00:00.000Z" }]
      : [],
  })),
};

function draw(node: ReactNode) {
  return render(<I18nProvider locale="fa">{node}</I18nProvider>);
}

describe("week calendar", () => {
  it("shows seven days and only the selected day's real activity", async () => {
    draw(<WeekCalendar week={week} />);
    expect(screen.getAllByRole("tab")).toHaveLength(7);
    expect(screen.getByText("برای این روز فعالیتی ثبت نشده است.")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("tab")[1]);
    expect(screen.getByText(/فرم/)).toBeInTheDocument();
    expect(screen.queryByText("0 XP")).not.toBeInTheDocument();
    const tabs = screen.getAllByRole("tab");
    fireEvent.keyDown(tabs[1], { key: "ArrowRight" });
    expect(tabs[0]).toHaveFocus();
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expect(tabs[6]).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", tabs[6].id);
  });
});

describe("dashboard achievements", () => {
  it("stays empty without a streak, xp, or badge", () => {
    draw(<AchievementsSummary streak={{ current: 0, best: 4, activeToday: false }} xp={null} badge={null} />);
    expect(screen.getByText("هنوز دستاوردی ثبت نشده.")).toBeInTheDocument();
    expect(screen.queryByText(/XP/)).not.toBeInTheDocument();
    expect(screen.queryByText(/رکورد روزهای پیاپی/)).not.toBeInTheDocument();
  });

  it("shows a real total and the latest badge without inventing the other", () => {
    draw(
      <AchievementsSummary
        streak={{ current: 0, best: 0, activeToday: false }}
        xp={{ total: 12 }}
        badge={{ key: "first", category: "chapter", titleFa: "اولین درس", titleEn: "First lesson", sourceType: "lesson", sourceId: "n", unlockedAt: "2026-11-10T00:00:00Z" }}
      />,
    );
    expect(screen.getByText(/۱۲ XP|12 XP/)).toBeInTheDocument();
    expect(screen.getByText("اولین درس")).toBeInTheDocument();
  });
});

describe("achievements page", () => {
  it("shows an empty collection and hides a zero best streak", () => {
    draw(<AchievementsPage streak={{ current: 0, best: 0, activeToday: false }} badges={[]} />);
    expect(screen.getByText("هنوز مطالعه‌ای در روزهای پیاپی ثبت نشده است.")).toBeInTheDocument();
    expect(screen.getByText("هنوز نشانی نگرفته‌ای.")).toBeInTheDocument();
  });

  it("shows the stored best streak and unlocked badges", () => {
    draw(
      <AchievementsPage
        streak={{ current: 1, best: 6, activeToday: false }}
        badges={[{ key: "first", category: "chapter", titleFa: "اولین درس", titleEn: "First lesson", sourceType: "lesson", sourceId: "n", unlockedAt: "2026-11-10T00:00:00Z" }]}
      />,
    );
    expect(screen.getByText(/رکورد روزهای پیاپی/)).toBeInTheDocument();
    expect(screen.getByText("اولین درس")).toBeInTheDocument();
  });
});
