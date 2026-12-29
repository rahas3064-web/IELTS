/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dictionaries, I18nProvider } from "@/src/i18n";
import { api } from "@/src/lib/api-client";
import { PlanPage } from "./plan-page";

vi.mock("@/src/auth/auth-provider", () => ({ useAuth: () => ({ me: null }) }));
vi.mock("@/src/lib/api-client", () => ({ api: { get: vi.fn() } }));
const get = vi.mocked(api.get);

afterEach(() => {
  cleanup();
  get.mockReset();
});

describe.each(["fa", "en"] as const)("study plan (%s)", (locale) => {
  const copy = dictionaries[locale];

  it("shows loading, then only the empty message on success", async () => {
    get.mockResolvedValueOnce({ plan: null });
    render(<MemoryRouter><I18nProvider locale={locale}><PlanPage /></I18nProvider></MemoryRouter>);
    expect(screen.getByLabelText(copy["state.loading"])).toBeInTheDocument();
    expect(await screen.findByText(copy["plan.empty"])).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/app/placement/plan?from=plan");
    expect(screen.queryByLabelText(copy["state.loading"])).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows only the error, then retries the same read and displays the saved plan", async () => {
    get.mockRejectedValueOnce(new Error("synthetic read failure")).mockResolvedValueOnce({
      plan: { chapterFrom: 6, chapterTo: 7, lessons: 4, minuteMin: 15, minuteMax: 20, days: 3, activeDays: [0, 2, 4], priority: ["writing"] },
    });
    render(<MemoryRouter><I18nProvider locale={locale}><PlanPage /></I18nProvider></MemoryRouter>);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy["plan.loadError"]);
    expect(screen.queryByText(copy["plan.empty"])).not.toBeInTheDocument();
    await userEvent.click(within(alert).getByRole("button", { name: copy["state.retry"] }));
    expect(await screen.findByText(copy["plan.lessons"])).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(copy["plan.empty"])).not.toBeInTheDocument();
    expect(screen.queryByLabelText(copy["state.loading"])).not.toBeInTheDocument();
    expect(get.mock.calls.map(([url]) => url)).toEqual(["/api/plan", "/api/plan"]);
  });
});

it("renders persisted dated activities and navigates to the matching skill", async () => {
  get.mockResolvedValueOnce({ plan: { id: "p", today: "2026-12-23", weekStart: "2026-12-19", tasks: [
    { id: "a", day: "2026-12-23", titleFa: "مرور خواندن", titleEn: "Reading review", skill: "reading", minutes: 10, status: "pending", sort: 0, kind: "review" },
    { id: "b", day: "2026-12-23", titleFa: "مرور شنیدن", titleEn: "Listening review", skill: "listening", minutes: 15, status: "done", sort: 1, kind: "review" },
    { id: "c", day: "2026-12-24", titleFa: "مرور نوشتن", titleEn: "Writing review", skill: "writing", minutes: 10, status: "pending", sort: 2, kind: "review" },
  ] } });
  render(<MemoryRouter><I18nProvider locale="en"><PlanPage /></I18nProvider></MemoryRouter>);
  expect(await screen.findByText("Reading review")).toBeInTheDocument();
  expect(screen.getByText("Listening review")).toBeInTheDocument();
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  expect(screen.getByRole("link", { name: "Open Reading practice" })).toHaveAttribute("href", "/app/practice?skill=reading");
  expect(screen.queryByText("Writing review")).not.toBeInTheDocument();
  await userEvent.click(screen.getByText("Upcoming days"));
  await userEvent.click(screen.getByRole("button", { name: /24 Dec/i }));
  expect(screen.getByText("Writing review")).toBeInTheDocument();
});

it("explains the planned goal, shows only saved reasons, and reviews the actual completion receipt", async () => {
  get.mockResolvedValueOnce({ plan: { id: "p", today: "2026-12-23", weekStart: "2026-12-19", targetBand: 6.5, dailyMinutes: 30, tasks: [
    { id: "a", day: "2026-12-23", titleFa: "مرور خواندن", titleEn: "Reading review", skill: "reading", minutes: 10, status: "pending", sort: 0, kind: "review", whyEn: "Review a previously studied text." },
    { id: "b", day: "2026-12-23", titleFa: "مرور شنیدن", titleEn: "Listening review", skill: "listening", minutes: 15, status: "done", sort: 1, kind: "review", completedAt: "2026-12-23T09:00:00Z", practiceResult: { status:"scored", rawScore:2, maxScore:3 } },
    { id: "c", day: "2026-12-22", titleFa: "مرور نوشتن", titleEn: "Writing review", skill: "writing", minutes: 10, status: "pending", sort: 0, kind: "review" },
  ] } });
  render(<MemoryRouter><I18nProvider locale="en"><PlanPage /></I18nProvider></MemoryRouter>);
  expect(await screen.findByText("Review a previously studied text.")).toBeInTheDocument();
  expect(screen.getByText("Target band")).toBeInTheDocument();
  expect(screen.getByText("6.5")).toBeInTheDocument();
  expect(screen.getByText("Past-due activities")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Review completion"));
  expect(screen.getByText("2 / 3")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Practise again" })).toHaveAttribute("href", "/app/practice?skill=listening");
});
