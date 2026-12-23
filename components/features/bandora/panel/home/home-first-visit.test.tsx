/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/src/i18n";
import { HomePage } from "@/components/features/bandora/panel/home-page";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/src/lib/api-client", async (original) => ({ ...await original<object>(), api: { get, post } }));
vi.mock("@/src/auth/auth-provider", () => ({
  useAuth: () => ({ me: { user: { id: "new-learner" }, placementCompleted: false, profile: { targetBand: 6.5 } } }),
}));
vi.mock("@/components/features/bandora/panel/shell/frame-context", () => ({
  useFrame: () => ({ data: null, loading: false, failed: false, refetch: vi.fn() }),
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function page(locale: "fa" | "en" = "fa") {
  return render(<MemoryRouter initialEntries={["/app"]}><I18nProvider locale={locale}><HomePage /></I18nProvider></MemoryRouter>);
}

it("makes placement the primary first-visit action and leaves practice available", async () => {
  get.mockResolvedValue({
    eligible: false, canContinueUnassessed: true,
    station: { title: { fa: "روان‌تر صحبت کن", en: "Find Your Flow" }, durationMinutes: { min: 15, max: 20 } },
  });
  page();
  const primary = await screen.findByRole("link", { name: "شروع تعیین سطح" });
  expect(primary).toHaveAttribute("href", "/app/placement/intro");
  expect(primary).toHaveClass("MuiButton-contained");
  expect(screen.getByRole("link", { name: "تمرین بدون تعیین سطح" })).toHaveAttribute("href", "/app/practice");
  expect(screen.queryByText("روان‌تر صحبت کن")).not.toBeInTheDocument();
  expect(screen.queryByText("مسیر یادگیری")).not.toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});

it("preserves access to an existing activity without elevating it to a new lesson", async () => {
  get.mockResolvedValue({ eligible: false, resumeExecutionId: "ongoing" });
  page("en");
  expect(await screen.findByRole("link", { name: "Start placement" })).toHaveClass("MuiButton-contained");
  expect(screen.getByRole("link", { name: "Practise without placement" })).toHaveAttribute("href", "/app/practice");
  expect(await screen.findByRole("link", { name: "Resume your previous activity" })).toHaveAttribute("href", "/app/lesson-executions/ongoing");
  expect(post).not.toHaveBeenCalled();
});
