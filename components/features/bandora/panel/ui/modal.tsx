import { useEffect, useId, useRef, type ReactNode } from "react";
import { useT } from "@/src/i18n";
import { BdIcon } from "@/components/features/bandora/panel/icons/bd-icon";

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Bottom sheet on phones either way; `dialog` is centred on wide screens. */
  variant?: "sheet" | "dialog";
  /** Required dialogs stay until the form succeeds. Escape, backdrop and the close button stay off. */
  dismissible?: boolean;
};

/** Accessible modal: Escape and backdrop close, Tab stays inside, focus returns to the opener. */
export function Modal({ open, onClose, title, children, variant = "sheet", dismissible = true }: ModalProps) {
  const { t } = useT();
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  onCloseRef.current = onClose;
  dismissibleRef.current = dismissible;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = panel.current;
    const field = root?.querySelector<HTMLElement>("input:not(:disabled), select:not(:disabled), textarea:not(:disabled)");
    const fallback = root?.querySelector<HTMLElement>(FOCUSABLE);
    (field ?? fallback)?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && dismissibleRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !root) return;
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const head = items[0];
      const tail = items[items.length - 1];
      if (!head || !tail) return;
      if (event.shiftKey && document.activeElement === head) {
        event.preventDefault();
        tail.focus();
      } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault();
        head.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <>
      {dismissible ? <button type="button" className="bd-backdrop" aria-label={t("common.close")} tabIndex={-1} onClick={onClose} /> : <div className="bd-backdrop" />}
      <div ref={panel} className={`bd-modal bd-modal--${variant}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="bd-modal__head">
          <h2 id={titleId} className="bd-modal__title">{title}</h2>
          {dismissible ? (
            <button type="button" className="bd-iconbtn" aria-label={t("common.close")} onClick={onClose}>
              <BdIcon name="close" size={24} />
            </button>
          ) : null}
        </div>
        <div className="bd-modal__body">{children}</div>
      </div>
    </>
  );
}
