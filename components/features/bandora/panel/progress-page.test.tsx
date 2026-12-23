// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/src/i18n";
import { useFrame, type FrameData, type FrameValue } from "./shell/frame-context";
import { ProgressPage } from "./progress-page";

vi.mock("./shell/frame-context", () => ({ useFrame: vi.fn() }));

afterEach(cleanup);

function mount(value: Pick<FrameValue, "data" | "loading" | "failed">, locale: "en" | "fa" = "en") {
  const refetch = vi.fn(async () => {});
  vi.mocked(useFrame).mockReturnValue({ ...value, refetch, setUnread: vi.fn() });
  render(<I18nProvider locale={locale}><ProgressPage /></I18nProvider>);
  return refetch;
}

const badge: FrameData["badges"][number] = {
  key: "reading", category: "skill", titleFa: "مطالعهٔ پیوسته · IELTS ۷٫۵",
  titleEn: "Consistent reading practice · تمرین ۷٫۵", sourceType: "lesson", sourceId: "fixture",
  unlockedAt: "2026-12-10T00:00:00Z",
};

function frame(best: number, badges: FrameData["badges"]): FrameData {
  return {
    unreadCount: 0, streak: { current: 0, best, activeToday: false },
    week: { start: "2026-12-13", today: "2026-12-15", days: [] },
    xp: null, latestBadge: null, badges,
    examCountdown: { days: null, date: null, precision: null },
    planToday: { total: 0, done: 0, hasPlan: false, tasks: [] },
    dailyGoal: { done: 0, total: 1 }, path: { mode: "start", chapters: [] },
  };
}

describe("Progress page", () => {
  it("only presents the XP balance provided by the frame", () => {
    mount({ data: { ...frame(0, []), xp: { total: 27 } }, loading: false, failed: false });
    expect(screen.getByText("27 XP")).toBeTruthy();
  });
  it("announces loading without empty or error copy", () => {
    mount({ data: null, loading: true, failed: false });
    expect(screen.getByRole("status").textContent).toBe("Loading");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("You haven’t earned any badges yet.")).toBeNull();
  });

  it("announces an error without adding a retry request", () => {
    const refetch = mount({ data: null, loading: false, failed: true });
    expect(screen.getByRole("alert").textContent).toBe("We couldn’t load your progress.");
    expect(within(screen.getByRole("alert")).queryByRole("button")).toBeNull();
    expect(refetch).not.toHaveBeenCalled();
  });

  it("keeps the existing empty and zero values separate from a real streak", () => {
    mount({ data: frame(0, []), loading: false, failed: false });
    expect(screen.getByText("Study on consecutive days to build a streak.")).toBeTruthy();
    expect(screen.getByText("You haven’t earned any badges yet.")).toBeTruthy();
    expect(screen.queryByText("0 days")).toBeNull();
  });

  it("uses the saved best streak and one localized title per earned badge", () => {
    mount({ data: frame(128, [badge]), loading: true, failed: true }, "fa");
    expect(screen.getByText("۱۲۸ روز")).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText(badge.titleFa).getAttribute("dir")).toBe("auto");
    expect(screen.queryByText(badge.titleEn)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("formats the supported one-day boundary in English", () => {
    mount({ data: frame(1, [badge]), loading: false, failed: false });
    expect(screen.getByText("1 day")).toBeTruthy();
    expect(screen.getByText(badge.titleEn)).toBeTruthy();
  });
});

it("removes the Bandora route layer declaration on unmount and keeps a preexisting tag", () => {
  const selector = "style[data-mui-layer-order]";
  const existing = document.createElement("style");
  existing.setAttribute("data-mui-layer-order", "preexisting");
  document.head.append(existing);
  try {
    const view = render(<I18nProvider locale="en"><ProgressPage /></I18nProvider>);
    expect(document.head.querySelectorAll(selector).length).toBeGreaterThan(1);
    view.unmount();
    expect(Array.from(document.head.querySelectorAll(selector))).toContain(existing);
    expect(document.head.querySelectorAll(selector)).toHaveLength(1);
  } finally {
    existing.remove();
  }
});
