/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ApiClientError } from "@/src/lib/api-client";
import { I18nProvider } from "@/src/i18n";
import { LearningPathPage } from "./learning-path";
import type { StationEligibility } from "./path-state";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/src/lib/api-client", async (original) => ({ ...await original<object>(), api: { get, post } }));
vi.mock("@/src/auth/auth-provider", () => ({ useAuth: () => ({ me: { user: { id: "learner" } } }) }));

afterEach(() => { cleanup(); vi.resetAllMocks(); });

const locked: StationEligibility = {
  eligible: false, reason: "prerequisite_required", resumeExecutionId: null, completedExecutionId: null,
  canContinueUnassessed: false,
  station: { title: { fa: "روان‌تر صحبت کن", en: "Find Your Flow" }, durationMinutes: { min: 15, max: 20 } },
};

function openPath(locale: "fa" | "en") {
  return render(<I18nProvider locale={locale}>
    <MemoryRouter initialEntries={["/app/learning-path"]}>
      <Routes>
        <Route path="/app/learning-path" element={<LearningPathPage />} />
        <Route path="/app/lesson-executions/:id" element={<h2>Existing execution</h2>} />
      </Routes>
    </MemoryRouter>
  </I18nProvider>);
}

it("shows a real prerequisite in the Persian sheet without providing a start action", async () => {
  get.mockResolvedValue(locked);
  openPath("fa");
  await userEvent.click(await screen.findByRole("button", { name: /روان‌تر صحبت کن/ }));
  const sheet = await screen.findByRole("dialog", { name: "جزئیات درس" });
  expect(within(sheet).getByText("ابتدا درس پیش‌نیاز را کامل کن.")).toBeVisible();
  expect(within(sheet).queryByRole("button", { name: "شروع درس" })).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

it("allows completed work to be reviewed without creating another execution", async () => {
  get.mockImplementation((url: string) => url.endsWith("/eligibility")
    ? Promise.resolve({ ...locked, completedExecutionId: "done", reason: null })
    : Promise.resolve({ lesson: { objectives: [], steps: [] } }));
  openPath("en");
  await userEvent.click(await screen.findByRole("button", { name: /Find Your Flow/ }));
  const sheet = await screen.findByRole("dialog", { name: "Lesson details" });
  expect(within(sheet).getByText("Complete")).toBeVisible();
  await userEvent.click(within(sheet).getByRole("button", { name: "Review lesson" }));
  expect(await screen.findByRole("heading", { name: "Existing execution" })).toBeVisible();
  expect(post).not.toHaveBeenCalled();
});

it("shows an empty state when the published station is unavailable", async () => {
  get.mockRejectedValue(new ApiClientError({ status: 404, code: "not_found" }));
  openPath("en");
  expect(await screen.findByText("There are no published lessons to show on your path yet.")).toBeVisible();
  expect(screen.queryByRole("button", { name: /Find Your Flow/ })).toBeNull();
});
