import { useRef, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, UserRound } from "lucide-react";
import { LocaleSwitch } from "./shell/locale-switch";
import Link from "@/components/link";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import { api } from "@/src/lib/api-client";
import { CardSkeleton, EmptyState } from "@/components/features/bandora/panel/ui/states";
import { displayName } from "@/server/auth/full-name.js";

/** Standalone feedback is unavailable; feedback inside activities has its own UI. */
export function UnpublishedSection({ titleKey }: { titleKey: string }) {
  const { t } = useT();
  return (
    <section className="bd-card bd-stack" aria-labelledby="section-title">
      <h2 id="section-title" className="bd-title">{t(titleKey)}</h2>
      <EmptyState message={t("section.unpublished")} actionHref="/app" actionLabel={t("section.back")} />
    </section>
  );
}

export function ProfilePage() {
  const { t } = useT();
  const { theme, setTheme } = useTheme();
  const { me } = useAuth();
  if (!me) return <CardSkeleton />;
  const { user } = me;
  return (
    <section className="bd-card bd-stack ods-profile" aria-labelledby="profile-title">
      <h2 id="profile-title" className="bd-title">{t("nav.profile")}</h2>
      <div className="ods-identity"><UserRound aria-hidden="true" /><bdi>{displayName(user.firstName, user.lastName)}</bdi></div>
      <dl>
        <div><dt>{t("profile.phone")}</dt><dd><bdi dir="ltr">{user.phone}</bdi></dd></div>
        <div><dt>{t("profile.email")}</dt><dd><bdi>{user.email ?? t("profile.none")}</bdi></dd></div>
      </dl>
      <div className="ods-preference"><span>{t("locale.label")}</span><LocaleSwitch /></div>
      <div className="ods-preference">
        <span id="appearance-label">{t("profile.appearance")}</span>
        <div className="ods-modes" role="group" aria-labelledby="appearance-label">
          {([["light", Sun], ["dark", Moon], ["system", Monitor]] as const).map(([mode, Icon]) => (
            <button type="button" key={mode} aria-pressed={(theme ?? "system") === mode} onClick={() => setTheme(mode)}>
              <Icon size={16} aria-hidden="true" />{t(`profile.${mode}`)}
            </button>
          ))}
        </div>
      </div>
      <DeleteAccount />
      <Link href="/app" className="bd-btn bd-btn--outline">{t("section.back")}</Link>
    </section>
  );
}

function DeleteAccount() {
  const { t } = useT();
  const { logout, refresh } = useAuth();
  const [word, setWord] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const confirmation = useRef<HTMLInputElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const ready = word === "حذف";

  function open() {
    dialog.current?.showModal();
    cancel.current?.focus();
  }

  function dismiss() {
    if (submitting.current) return;
    dialog.current?.close();
    setWord("");
    setError("");
    trigger.current?.focus();
  }

  async function submit() {
    if (!ready || submitting.current || !dialog.current?.open) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      await api.post("/api/account/delete", { confirmation: "حذف" });
    } catch {
      submitting.current = false;
      setError(t("profile.deleteFailed"));
      setPending(false);
      return;
    }
    try {
      await logout();
    } catch {
      // Deletion already succeeded. Re-read the session without resubmitting it.
      await refresh();
    }
  }

  return (
    <>
      <button ref={trigger} type="button" className="bd-btn bd-btn--outline" onClick={open}>
        {t("profile.delete")}
      </button>
      <dialog
        ref={dialog}
        className="bd-modal bd-modal--dialog"
        aria-labelledby="delete-title"
        aria-describedby="delete-hint"
        onCancel={(event) => {
          event.preventDefault();
          dismiss();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          if (submitting.current) {
            event.preventDefault();
          } else if (event.shiftKey && event.target === confirmation.current) {
            event.preventDefault();
            cancel.current?.focus();
          } else if (!event.shiftKey && event.target === cancel.current) {
            event.preventDefault();
            confirmation.current?.focus();
          }
        }}
      >
        <h3 id="delete-title" className="bd-modal__title">{t("profile.delete")}</h3>
        <p id="delete-hint">{t("profile.deleteHint")}</p>
        <div className="bd-stack" aria-busy={pending}>
          <label className="bd-field">
            {t("profile.deleteLabel")}
            <input ref={confirmation} value={word} autoComplete="off" disabled={pending} onChange={(event) => setWord(event.target.value)} />
          </label>
          {error ? <p role="alert">{error}</p> : null}
          <button type="button" className="bd-btn bd-btn--solid" disabled={!ready || pending} onClick={() => void submit()}>
            {t("profile.delete")}
          </button>
          <button ref={cancel} type="button" className="bd-btn bd-btn--outline" disabled={pending} onClick={dismiss}>
            {t("profile.deleteCancel")}
          </button>
        </div>
      </dialog>
    </>
  );
}

// The subscription page lives in ./subscription (plans, quotas, checkout).
export { SubscriptionPage } from "@/components/features/bandora/panel/subscription/subscription-page";
