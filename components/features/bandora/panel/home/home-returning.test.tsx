/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/src/i18n";
import { HomePage } from "@/components/features/bandora/panel/home-page";

const { get, post, frame } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), frame: { data: null as unknown, failed: false, loading: false, refetch: vi.fn() } }));
vi.mock("@/src/lib/api-client", async (original) => ({ ...await original<object>(), api: { get, post } }));
vi.mock("@/src/auth/auth-provider", () => ({
  useAuth: () => ({ me: { user: { id: "returning-learner" }, placementCompleted: true, profile: { targetBand: 6.5 } } }),
}));
vi.mock("@/components/features/bandora/panel/shell/frame-context", () => ({ useFrame: () => frame }));
afterEach(() => { cleanup(); vi.resetAllMocks(); frame.data = null; frame.failed = false; frame.loading = false; });

function page() {
  get.mockResolvedValue({ eligible: true, station: { title: { fa: "روان‌تر صحبت کن", en: "Find Your Flow" }, durationMinutes: { min: 15, max: 20 } } });
  render(<MemoryRouter><I18nProvider locale="en"><HomePage /></I18nProvider></MemoryRouter>);
}

it("shows today's actual tasks and their status before the optional lesson; no duplicate curriculum launch", async () => {
  frame.data = { planToday: { hasPlan: true, done: 1, total: 2, tasks: [
    { id: "a", titleFa: "مرور شنیداری", titleEn: "Listening review", minutes: 10, status: "done", sort: 1, skill: "listening" },
    { id: "b", titleFa: "مرور خواندن", titleEn: "Reading review", minutes: 15, status: "pending", sort: 2, skill: "reading" },
  ] }, streak: { current: 2 }, xp: { total: 25 }, badges: [], week: { days: [] } };
  page();
  const today = screen.getByRole("region", { name: "Today's plan" });
  expect(within(today).getByText("Reading review")).toBeInTheDocument();
  expect(within(today).getByText("Listening review")).toBeInTheDocument();
  expect(within(today).getByText("Completed")).toBeInTheDocument();
  expect(within(today).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  expect(within(today).getByRole("link", { name: "Go to practice" })).toHaveAttribute("href", "/app/practice?skill=reading");
  expect(await screen.findAllByRole("button", { name: "Start lesson" })).toHaveLength(1);
  expect(screen.queryByRole("heading", { name: "Find Your Flow", level: 2 })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Learning path" })).not.toBeInTheDocument();
  expect(screen.getByText("25 XP")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "View placement result" })).toHaveAttribute("href", "/app/placement/result");
});

it("does not imply an absent plan is finished or invent progress when data fails", async () => {
  frame.failed = true;
  page();
  expect(screen.getByText("We couldn't load today's plan.")).toBeInTheDocument();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  expect(screen.queryByText("0 XP")).not.toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "Start lesson" })).toBeVisible();
});
