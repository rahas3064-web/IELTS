/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LandingPage } from "./landing-page";

const state = vi.hoisted(() => ({ mobile: false }));
vi.mock("./use-bandora-motion", async (importOriginal) => ({
  ...await importOriginal<typeof import("./use-bandora-motion")>(),
  useMobileWidth: () => state.mobile,
  useBandoraMotion: () => undefined,
}));
vi.mock("@/src/lib/api-client", () => ({
  api: { get: vi.fn().mockResolvedValue({ smsOtp: true }) },
}));

afterEach(cleanup);

function renderLanding(mobile: boolean) {
  state.mobile = mobile;
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<h1>Signup destination</h1>} />
        <Route path="/login" element={<h1>Login destination</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("landing customer entry", () => {
  it.each([0, 1, 2, 3])("opens signup from desktop CTA %i", async (index) => {
    renderLanding(false);
    const links = screen.getAllByRole("link", { name: "شروع رایگان" });
    expect(links).toHaveLength(4);
    await userEvent.click(links[index]);
    expect(await screen.findByRole("heading", { name: "Signup destination" })).toBeVisible();
  });

  it("opens signup from the mobile menu", async () => {
    renderLanding(true);
    await userEvent.click(screen.getByRole("button", { name: "منو" }));
    await userEvent.click(screen.getAllByRole("link", { name: "شروع رایگان" })[0]);
    expect(await screen.findByRole("heading", { name: "Signup destination" })).toBeVisible();
  });

  it("keeps the existing login destination", async () => {
    renderLanding(false);
    await userEvent.click(screen.getByRole("link", { name: "ورود" }));
    expect(await screen.findByRole("heading", { name: "Login destination" })).toBeVisible();
  });
});
