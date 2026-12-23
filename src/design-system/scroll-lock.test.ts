// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { observeDocumentScrollLock } from "./scroll-lock";

const disposers: (() => void)[] = [];

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.replaceChildren();
  document.documentElement.removeAttribute("style");
  vi.restoreAllMocks();
});

function createScope() {
  const scope = document.createElement("div");
  document.body.append(scope);
  const dispose = observeDocumentScrollLock(scope);
  disposers.push(dispose);
  return { scope, dispose };
}

function addModal(scope: HTMLElement, lock = true) {
  const modal = document.createElement("div");
  modal.className = "MuiModal-root";
  modal.style.setProperty("--bandora-lock-document-scroll", lock ? "1" : "0");
  scope.append(modal);
  return modal;
}

it("locks the document while a scoped modal is active and restores preexisting styles", async () => {
  const root = document.documentElement;
  root.style.overflowY = "scroll";
  vi.spyOn(root, "clientWidth", "get").mockReturnValue(window.innerWidth - 15);
  const { scope } = createScope();
  const modal = addModal(scope);
  await vi.waitFor(() => expect(root.style.overflowY).toBe("hidden"));
  expect(root.style.scrollbarGutter).toBe("stable");
  modal.remove();
  await vi.waitFor(() => expect(root.style.overflowY).toBe("scroll"));
  expect(root.style.scrollbarGutter).toBe("");
});

it("keeps the lock for nested modals and releases it on scope unmount", async () => {
  const root = document.documentElement;
  const outer = createScope();
  const nested = createScope();
  const parent = addModal(outer.scope);
  addModal(nested.scope);
  await vi.waitFor(() => expect(root.style.overflowY).toBe("hidden"));
  parent.remove();
  outer.dispose();
  expect(root.style.overflowY).toBe("hidden");
  nested.dispose();
  expect(root.style.overflowY).toBe("");
});

it("ignores modals that opt out of locking and notices active state changes", async () => {
  const root = document.documentElement;
  const { scope } = createScope();
  const modal = addModal(scope, false);
  await Promise.resolve();
  expect(root.style.overflowY).toBe("");
  modal.style.setProperty("--bandora-lock-document-scroll", "1");
  modal.classList.add("active");
  await vi.waitFor(() => expect(root.style.overflowY).toBe("hidden"));
  modal.style.setProperty("--bandora-lock-document-scroll", "0");
  modal.classList.remove("active");
  await vi.waitFor(() => expect(root.style.overflowY).toBe(""));
});
