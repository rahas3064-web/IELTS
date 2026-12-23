/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/src/i18n";
import { ProfilePage } from "@/components/features/bandora/panel/account-pages";

const post = vi.fn(async (_path: string, _body?: unknown) => ({ ok: true }));
const logout = vi.fn(async () => undefined);

// jsdom lacks the native dialog methods. Browser QA covers modal keyboard behavior.
beforeAll(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    } },
  });
});

afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

vi.mock("@/src/lib/api-client", () => ({
  api: { post: (...args: [string, unknown?]) => post(...args) },
}));

vi.mock("@/src/auth/auth-provider", () => ({
  useAuth: () => ({
    me: { user: { firstName: "سارا", lastName: "احمدی", phone: "09120000000", email: null } },
    logout,
  }),
}));

afterEach(() => {
  cleanup();
  post.mockClear();
  logout.mockClear();
});

function draw() {
  return render(
    <I18nProvider locale="fa">
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    </I18nProvider>,
  );
}

describe("profile account deletion", () => {
  it("deletes the account only after the word حذف is typed", async () => {
    const user = userEvent.setup();
    draw();
    const trigger = screen.getByRole("button", { name: "حذف حساب" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog");
    const cancel = within(dialog).getByRole("button", { name: "انصراف" });
    expect(cancel).toHaveFocus();
    const confirm = within(dialog).getByRole("button", { name: "حذف حساب" });
    expect(confirm).toBeDisabled();
    await user.type(screen.getByLabelText("تأیید حذف"), "نه");
    expect(confirm).toBeDisabled();
    expect(post).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("تأیید حذف"));
    await user.type(screen.getByLabelText("تأیید حذف"), "حذف");
    await user.keyboard("{Enter}");
    expect(post).not.toHaveBeenCalled();
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(post).toHaveBeenCalledWith("/api/account/delete", { confirmation: "حذف" });
    expect(logout).toHaveBeenCalled();
  });

  it("restores focus on close and clears the typed confirmation", async () => {
    const user = userEvent.setup();
    draw();
    const trigger = screen.getByRole("button", { name: "حذف حساب" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByRole("textbox"), "حذف");
    await user.click(within(dialog).getByRole("button", { name: "انصراف" }));
    expect(trigger).toHaveFocus();
    await user.click(trigger);
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(post).not.toHaveBeenCalled();
  });
});
