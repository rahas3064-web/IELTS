import { useId, useState, type FormEvent } from "react";
import { api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import Link from "@/components/link";
import { AuthTerms } from "./auth-notes";

type EmailLoginProps = {
  onBack?: () => void;
  onCreateAccount?: () => void;
};

/** Sign-in with phone or email plus password. Failures stay generic. */
export function EmailLogin({ onBack, onCreateAccount }: EmailLoginProps) {
  const i18n = useT();
  const { t, locale } = i18n;
  const { refresh } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [usePhone, setUsePhone] = useState(false);
  const emailId = useId();
  const passwordId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const raw = identifier.trim();
    if (raw === "" || password === "") {
      setError(t("login.password.required"));
      return;
    }
    if (!usePhone && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
      setError(locale === "fa" ? "نشانی ایمیل را بررسی کنید." : "Check your email address.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = usePhone ? { phone: raw, password } : { email: raw, password };
      await api.post("/api/auth/password/login", { ...body, acceptedLegal: true });
      await refresh();
    } catch (failure) {
      setError(errorText(failure, i18n));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="bd-field">
        <label htmlFor={emailId}>{usePhone ? t("login.phone.label") : t("login.email.label")}</label>
        <input
          id={emailId}
          className="bd-input bd-input--ltr"
          type={usePhone ? "tel" : "email"}
          dir="ltr"
          autoComplete="username"
          value={identifier}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${emailId}-e` : undefined}
          onChange={(event) => setIdentifier(event.target.value)}
        />
        {error ? <p id={`${emailId}-e`} className="bd-alert" role="alert">{error}</p> : null}
      </div>
      <div className="bd-field">
        <label htmlFor={passwordId}>{t("login.email.password")}</label>
        <input
          id={passwordId}
          className="bd-input bd-input--ltr"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>
      <p className="bd-hint"><Link href="/forgot-password">{t("login.password.forgot")}</Link></p>
      <AuthTerms id={`${emailId}-terms`} />
      <button type="submit" aria-describedby={`${emailId}-terms`} className="bd-btn bd-btn--solid bd-btn--block" disabled={busy}>
        {busy ? t("login.email.sending") : t("login.email.submit")}
      </button>
      <div className="bd-auth__more">
        <button type="button" className="bd-linkbtn" onClick={() => { setUsePhone(!usePhone); setIdentifier(""); setError(null); }}>
          {usePhone
            ? locale === "fa" ? "ورود با ایمیل و رمز عبور" : "Use email and password"
            : locale === "fa" ? "ورود با شماره و رمز عبور" : "Use phone number and password"}
        </button>
        {onCreateAccount ? (
          <button type="button" className="bd-linkbtn" onClick={onCreateAccount}>{t("login.password.signup")}</button>
        ) : null}
        {onBack ? (
          <button type="button" className="bd-linkbtn" onClick={onBack}>
            {t("login.email.back")}
          </button>
        ) : null}
      </div>
    </form>
  );
}
