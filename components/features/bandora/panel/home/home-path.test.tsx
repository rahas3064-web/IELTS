/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { I18nProvider } from "@/src/i18n";
import { ApiClientError } from "@/src/lib/api-client";
import { HomePage } from "@/components/features/bandora/panel/home-page";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/src/lib/api-client", async (original) => ({ ...await original<object>(), api: { get, post } }));
vi.mock("@/src/auth/auth-provider", () => ({
  useAuth: () => ({ me: { user: { id: "learner-1" }, placementCompleted: true } }),
}));
vi.mock("@/components/features/bandora/panel/shell/frame-context", () => ({
  useFrame: () => ({
    data: { path: { chapters: [{ nodes: [{ id: "legacy-demo" }] }] } },
    loading: false, failed: false, refetch: vi.fn(),
  }),
}));

afterEach(() => { cleanup(); vi.resetAllMocks(); });

function dashboard(locale: "fa" | "en" = "fa") {
  return render(
    <MemoryRouter initialEntries={["/app"]}>
      <I18nProvider locale={locale}>
        <Routes>
          <Route path="/app" element={<HomePage />} />
          <Route path="/app/lesson-executions/:id" element={<p>Lesson opened</p>} />
        </Routes>
      </I18nProvider>
    </MemoryRouter>,
  );
}

it("shows a real practice action when no mapped lesson is available", async () => {
  get.mockRejectedValue(new ApiClientError({ code: "not_found", status: 404 }));
  dashboard();
  expect(await screen.findByRole("link", { name: "رفتن به تمرین‌ها" })).toHaveAttribute("href", "/app/practice");
  expect(screen.getByText("در حال حاضر درسی برای شروع در مسیرت در دسترس نیست.")).toBeInTheDocument();
  expect(document.querySelector('a[href*="legacy-demo"]')).toBeNull();
});

it("opens the mapped lesson only after the learner explicitly chooses to start without placement", async () => {
  get.mockResolvedValue({
    eligible: false, canContinueUnassessed: true, reason: "placement_choice_required",
    station: { title: { fa: "روان‌تر صحبت کن", en: "Find Your Flow" }, durationMinutes: { min: 15, max: 20 } },
  });
  post.mockResolvedValue({ lessonUrl: "/app/lesson-executions/pilot" });
  dashboard("en");
  const [start] = await screen.findAllByRole("button", { name: "Start without placement" });
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(start);
  expect(await screen.findByText("Lesson opened")).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith(expect.stringMatching(/\/start$/), { entryMode: "continue_unassessed" }, { idempotencyKey: expect.any(String) });
});

it("does not launch or show an invented node when a prerequisite is missing", async () => {
  get.mockResolvedValue({ eligible: false, reason: "prerequisite_required", station: null });
  dashboard();
  expect(await screen.findByText("برای باز شدن این درس، ابتدا پیش‌نیاز آن را کامل کن.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "شروع درس" })).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

it("continues the existing execution from the available activity without starting a new lesson", async () => {
  get.mockResolvedValue({
    eligible: false, resumeExecutionId: "ongoing",
    station: { title: { fa: "روان‌تر صحبت کن", en: "Find Your Flow" }, durationMinutes: { min: 15, max: 20 } },
  });
  dashboard();
  const resume = await screen.findByRole("button", { name: "ادامهٔ درس" });
  fireEvent.click(resume);
  expect(await screen.findByText("Lesson opened")).toBeVisible();
  expect(post).not.toHaveBeenCalled();
});

it("toggles the optional activity details without starting Find Your Flow", async () => {
  get.mockResolvedValue({
    eligible: true,
    station: { title: { fa: "روان‌تر صحبت کن", en: "Find Your Flow" }, durationMinutes: { min: 15, max: 20 } },
  });
  dashboard();
  const toggle = await screen.findByRole("button", { name: /جزئیات.*روان‌تر صحبت کن/ });
  const panel = document.getElementById(toggle.getAttribute("aria-controls")!);
  expect(panel).toBeVisible();
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(panel).not.toBeVisible();
  fireEvent.click(toggle);
  expect(panel).toBeVisible();
  expect(post).not.toHaveBeenCalled();
});

it("links to an existing completion without starting the lesson again", async () => {
  get.mockResolvedValue({
    eligible: false, completedExecutionId: "completed",
    nextLesson: { available: false },
    station: { title: { fa: "روان‌تر صحبت کن", en: "Find Your Flow" }, durationMinutes: { min: 15, max: 20 } },
  });
  dashboard("en");
  expect(await screen.findByRole("heading", { name: "You finished the lesson" })).toBeInTheDocument();
  expect(screen.getByText("The next lesson isn’t available yet.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Start lesson" })).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "Review lesson" }));
  expect(await screen.findByText("Lesson opened")).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});
