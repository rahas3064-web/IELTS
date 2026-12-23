const lockProperty = "--bandora-lock-document-scroll";
const activeLocks = new WeakMap<Document, { count: number; restore: () => void }>();

function acquireDocumentLock(document: Document) {
  const existing = activeLocks.get(document);
  if (existing) {
    existing.count += 1;
    return;
  }

  const root = document.documentElement;
  const view = document.defaultView;
  if (!view) return;

  const style = root.style;
  const properties = ["overflow-x", "overflow-y", "scrollbar-gutter"] as const;
  const previous = properties.map((name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)] as const);

  // A classic scrollbar normally consumes viewport width. Keep that width when
  // overflow is hidden, without reserving space on overlay-scrollbar devices.
  if (view.innerWidth > root.clientWidth && !view.getComputedStyle(root).scrollbarGutter.includes("stable")) {
    style.setProperty("scrollbar-gutter", "stable");
  }
  style.setProperty("overflow-x", "hidden");
  style.setProperty("overflow-y", "hidden");

  activeLocks.set(document, {
    count: 1,
    restore: () => {
      for (const [name, value, priority] of previous) {
        if (value) style.setProperty(name, value, priority);
        else style.removeProperty(name);
      }
    },
  });
}

function releaseDocumentLock(document: Document) {
  const lock = activeLocks.get(document);
  if (lock && --lock.count === 0) {
    lock.restore();
    activeLocks.delete(document);
  }
}

/** MUI locks the portal scope. While a scoped modal is active, also lock the document. */
export function observeDocumentScrollLock(scope: HTMLElement) {
  const document = scope.ownerDocument;
  const view = document.defaultView;
  if (!view) return () => {};

  let locked = false;
  const sync = () => {
    const shouldLock = Array.from(scope.querySelectorAll(".MuiModal-root")).some(
      (modal) => view.getComputedStyle(modal).getPropertyValue(lockProperty).trim() === "1",
    );
    if (shouldLock === locked) return;
    if (shouldLock) acquireDocumentLock(document);
    else releaseDocumentLock(document);
    locked = shouldLock;
  };

  const observer = new view.MutationObserver(sync);
  observer.observe(scope, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  sync();
  return () => {
    observer.disconnect();
    if (locked) releaseDocumentLock(document);
  };
}
