/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/src/i18n";
import { PracticePage } from "./practice-page";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const refetch = vi.hoisted(() => vi.fn());
vi.mock("../shell/frame-context", () => ({ useFrame: () => ({ refetch }) }));
vi.mock("@/src/lib/api-client", async (original) => ({ ...await original<object>(), api: { get, post } }));
vi.mock("@/src/auth/auth-provider", () => ({ useAuth: () => ({ me: { user: { id: "learner" } } }) }));
afterEach(() => { sessionStorage.clear(); cleanup(); vi.resetAllMocks(); });

const set = { id: "s", skill: "listening", title: "تمرین شنیداری", titleEn: "Listening test", partNo: 1, locked: false };
const catalog = { maxPart: 1, sets: [set, { ...set, id: "b", titleEn: "Second", partNo: 2, locked: true }] };
function renderCenter(locale: "fa" | "en" = "en") {
  return render(<MemoryRouter><I18nProvider locale={locale}><PracticePage /></I18nProvider></MemoryRouter>);
}

it("separates loading, retryable failure and empty catalog", async () => {
  get.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ sets: [], maxPart: 1 });
  renderCenter();
  expect(screen.getByText(/Loading practice/)).toBeInTheDocument();
  await screen.findByRole("alert");
  expect(screen.queryByText(/no published/i)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText(/no published practice/i, { selector: "p" });
  expect(screen.queryByRole("alert")).toBeNull();
});

it("distinguishes a locked set from an unpublished skill", async () => {
  get.mockResolvedValue(catalog);
  renderCenter();
  await screen.findByText("Outside your plan");
  expect(screen.getByRole("radio", { name: "Listening" })).toBeChecked();
  expect(screen.getAllByRole("button", { name: /Start practice/ })).toHaveLength(1);
  expect(screen.getByRole("link")).toHaveAttribute("href", "/app/subscription");
  fireEvent.click(screen.getByRole("radio", { name: "Speaking" }));
  expect(screen.getByText(/no published sets/i, { selector: "p" })).toBeInTheDocument();
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

it.each([0, null])("respects the server lock flag and Persian access copy for %s", async (maxPart) => {
  get.mockResolvedValue({ maxPart, sets: [{ ...set, locked: maxPart === 0 }] });
  renderCenter("fa");
  await screen.findByText(set.title);
  expect(screen.getByText(maxPart === 0 ? /دسترسی به تمرین‌ها ندارد/ : /همهٔ تمرین/)).toBeInTheDocument();
  expect(!!screen.queryByRole("button", { name: /شروع تمرین/ })).toBe(maxPart === null);
});

it("resumes only a server-confirmed matching attempt and submits its answers", async () => {
  get.mockResolvedValue(catalog);
  post.mockResolvedValueOnce({ attemptId: "a", items: [{ id: "q", stem: { prompt: "Question" } }] })
    .mockResolvedValueOnce({ attemptId: "a" }).mockResolvedValueOnce({ status: "scored", band: 7 });
  renderCenter();
  fireEvent.click(await screen.findByRole("button", { name: /Start practice/ }));
  fireEvent.change(await screen.findByRole("textbox"), { target: { value: "answer" } });
  fireEvent.click(screen.getByText("Back to Practice Center"));
  fireEvent.click(screen.getByText("Resume practice"));
  expect(await screen.findByRole("textbox")).toHaveValue("answer");
  fireEvent.click(screen.getByText("Submit"));
  await screen.findByRole("status");
  expect(post).toHaveBeenLastCalledWith("/api/practice/attempts/a/submit", { answers: [{ itemId: "q", value: "answer" }] });
  expect(refetch).toHaveBeenCalledOnce();
});

it("prevents empty submission if an open attempt has no local questions", async () => {
  get.mockResolvedValue(catalog);
  post.mockResolvedValue({ attemptId: "existing" });
  renderCenter();
  fireEvent.click(await screen.findByRole("button", { name: /Start practice/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/questions/);
  expect(screen.queryByText("Submit")).toBeNull();
});

const reloadKey = "bandora.practice.reload.v1";
const question = { id: "q", stem: { prompt: "Question" } };

function seedDraft(userId = "learner", expires = Date.now() + 60000) {
  sessionStorage.setItem(reloadKey, JSON.stringify({
    userId, expires, attempt: { id: "a", set, items: [question], values: { q: "private draft" } },
  }));
}

it("restores a reload only after explicit, server-confirmed resume", async () => {
  get.mockResolvedValue(catalog);
  post.mockResolvedValueOnce({ attemptId: "a", items: [question] }).mockResolvedValueOnce({ attemptId: "a" });
  const first = renderCenter();
  fireEvent.click(await screen.findByRole("button", { name: /Start practice/ }));
  fireEvent.change(await screen.findByRole("textbox"), { target: { value: "private draft" } });
  fireEvent(window, new Event("pagehide"));
  first.unmount();
  renderCenter();
  const resume = await screen.findByText("Resume practice");
  expect(sessionStorage.getItem(reloadKey)).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(resume);
  expect(await screen.findByRole("textbox")).toHaveValue("private draft");
  expect(post).toHaveBeenCalledTimes(2);
});

it.each(["other account", "expired", "invalid"])("discards a draft for %s", async (reason) => {
  if (reason === "invalid") sessionStorage.setItem(reloadKey, "{");
  else seedDraft(reason === "expired" ? "learner" : "other", reason === "expired" ? 1 : Date.now() + 60000);
  get.mockResolvedValue(catalog);
  renderCenter();
  await screen.findByRole("button", { name: /Start practice/ });
  expect(screen.queryByText("Resume practice")).toBeNull();
  expect(sessionStorage.getItem(reloadKey)).toBeNull();
});

it("never restores a draft after entitlement is lost", async () => {
  seedDraft();
  get.mockResolvedValue({ maxPart: 0, sets: [{ ...set, locked: true }] });
  renderCenter();
  await screen.findByText("Outside your plan");
  expect(screen.queryByRole("button")).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

it("does not copy answers into a new attempt on the same set", async () => {
  seedDraft();
  get.mockResolvedValue(catalog);
  post.mockResolvedValue({ attemptId: "different", items: [question] });
  renderCenter();
  fireEvent.click(await screen.findByText("Resume practice"));
  expect(await screen.findByRole("textbox")).toHaveValue("");
});

it("opens the skill requested by a study-plan activity instead of the default set", async () => {
  get.mockResolvedValue({ maxPart: 1, sets: [set, { ...set, id: "r", skill: "reading", titleEn: "Reading test" }] });
  render(<MemoryRouter initialEntries={["/app/practice?skill=reading"]}><I18nProvider locale="en"><PracticePage /></I18nProvider></MemoryRouter>);
  expect(await screen.findByText("Reading test")).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Reading" })).toBeChecked();
  expect(screen.queryByText("Listening test")).not.toBeInTheDocument();
});
