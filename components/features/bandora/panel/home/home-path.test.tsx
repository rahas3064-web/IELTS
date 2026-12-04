/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { I18nProvider } from "@/src/i18n";
import { HomePage } from "@/components/features/bandora/panel/home-page";

vi.mock("@/src/auth/auth-provider", () => ({
  useAuth: () => ({ me: { user: { firstName: "ها" }, placementCompleted: true, subscription: { plan: "free" } } }),
}));

vi.mock("@/components/features/bandora/panel/shell/frame-context", () => ({
  useFrame: () => ({
    data: {
      path: {
        mode: "start",
        chapters: [
          {
            key: "c1",
            titleFa: "فصل ۱",
            from: 5,
            to: 5.5,
            locked: false,
            nodes: [
              { id: "n1", kind: "lesson", premium: false, state: "done" },
              { id: "n2", kind: "practice", premium: false, state: "current" },
              { id: "n3", kind: "review", premium: false, state: "locked" },
            ],
          },
        ],
      },
    },
    loading: false,
    failed: false,
    refetch: async () => {},
    setUnread: () => {},
  }),
}));

afterEach(cleanup);

describe("home path", () => {
  it("keeps only the chapter banner and the stations", () => {
    render(
      <MemoryRouter>
        <I18nProvider locale="fa">
          <HomePage />
        </I18nProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /فصل ۱/ })).toHaveAttribute("href", "/app/grammar/c1");
    expect(screen.getByRole("link", { name: "تمرین" })).toHaveAttribute("href", "/app/learn/n2");
    expect(screen.getByText("شروع")).toBeInTheDocument();
    expect(screen.queryByText("کار بعدی")).not.toBeInTheDocument();
    expect(screen.queryByText("برنامه امروز")).not.toBeInTheDocument();
  });
});
