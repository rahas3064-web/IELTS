/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/src/i18n";
import { PlacementPage } from "@/components/features/bandora/panel/placement/placement-page";
const { get, post, put } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/src/lib/api-client", async (original) => ({ ...await original<object>(), api: { get, post, put } }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
it("shows a completed progress state instead of skill one after the final section", async () => {
  const skills = ["listening","reading","writing","speaking"];
  let finished = false;
  get.mockImplementation(async (url: string) => {
    if (url.endsWith("/current")) return { attempt: { id: "local" } };
    if (url.endsWith("/speaking")) return { items: [{ id: "sample", stem: { prompt: "Describe a park." } }] };
    return { mode: "quick", skills: skills.map((skill) => ({ skill, status: skill === "speaking" && !finished ? "in_progress" : "completed", deadlineAt: new Date(Date.now()+60000).toISOString() })) };
  });
  post.mockImplementation(async (url: string) => {
    if (url.endsWith("/complete")) finished = true;
    return { deadlineAt: new Date(Date.now()+60000).toISOString() };
  });
  render(<MemoryRouter><I18nProvider locale="en"><PlacementPage /></I18nProvider></MemoryRouter>);
  expect(await screen.findByText("Describe a park.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /finish this skill/i }));
  expect(await screen.findByText("Assessment finished")).toBeInTheDocument();
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow","4");
  expect(screen.getByRole("link", { name: /view results/i })).toHaveAttribute("href","/app/placement/result");
});
