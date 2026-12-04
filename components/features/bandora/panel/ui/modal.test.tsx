/** @vitest-environment jsdom */
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { I18nProvider } from "@/src/i18n";
import { Modal } from "@/components/features/bandora/panel/ui/modal";

afterEach(cleanup);

function Harness() {
  const [password, setPassword] = useState("");
  return (
    <I18nProvider locale="fa">
      <Modal open onClose={() => undefined} title="رمز" variant="dialog">
        <label htmlFor="pw">رمز عبور</label>
        <input id="pw" value={password} onChange={(event) => setPassword(event.target.value)} />
      </Modal>
    </I18nProvider>
  );
}

describe("modal focus", () => {
  it("keeps the field focused after the first character", () => {
    render(<Harness />);
    const field = screen.getByLabelText("رمز عبور");
    field.focus();
    fireEvent.change(field, { target: { value: "a" } });
    expect(document.activeElement).toBe(field);
  });
});
