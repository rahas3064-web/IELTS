import { useId, useRef, useState, type FormEvent } from "react";
import { Eye, EyeSlash as EyeOff } from "@/src/design-system/icons/phosphor";
import { api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { normalizePhone } from "@/src/lib/phone";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import Link from "@/components/link";
import { AuthTerms } from "./auth-notes";

type EmailLoginProps = { onBack?: () => void; onCreateAccount?: () => void };

export function EmailLogin({ onBack, onCreateAccount }: EmailLoginProps) {
  const i18n = useT();
  const { t, locale } = i18n;
  const fa = locale === "fa";
  const { refresh } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [fields, setFields] = useState<{ identifier?: string; password?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [usePhone, setUsePhone] = useState(false);
  const [show, setShow] = useState(false);
  const identifierInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const emailId = useId();
  const passwordId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const raw = identifier.trim();
    const identifierError = usePhone
      ? !normalizePhone(raw) ? t("login.phone.invalid") : undefined
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? fa ? "نشانی ایمیل را بررسی کنید." : "Enter a valid email address." : undefined;
    const passwordError = password === "" ? fa ? "رمز عبور را وارد کنید." : "Enter your password." : undefined;
    setFields({ identifier: identifierError, password: passwordError });
    setError(null);
    if (identifierError || passwordError) {
      (identifierError ? identifierInput : passwordInput).current?.focus();
      return;
    }
    setBusy(true);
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
    <form onSubmit={submit} noValidate aria-busy={busy}>
      <div className="bd-field">
        <label htmlFor={emailId}>{usePhone ? t("login.phone.label") : t("login.email.label")}</label>
        <input id={emailId} ref={identifierInput} className="bd-input bd-input--ltr" type={usePhone ? "tel" : "email"}
          inputMode={usePhone ? "numeric" : "email"} dir="ltr" autoComplete="username" placeholder={usePhone ? "09…" : undefined}
          value={identifier} aria-invalid={!!fields.identifier} aria-describedby={fields.identifier ? emailId + "-e" : undefined}
          onChange={(event) => { setIdentifier(event.target.value); setFields({ ...fields, identifier: undefined }); setError(null); }} />
        {fields.identifier && <p id={emailId + "-e"} className="bd-field-error" role="alert">{fields.identifier}</p>}
      </div>
      <div className="bd-field">
        <label htmlFor={passwordId}>{t("login.email.password")}</label>
        <div className="bd-password-input">
          <input id={passwordId} ref={passwordInput} autoComplete="current-password" dir="ltr"
            className="bd-input bd-input--ltr" type={show ? "text" : "password"} value={password}
            aria-invalid={!!fields.password} aria-describedby={fields.password ? passwordId + "-e" : undefined}
            onChange={(event) => { setPassword(event.target.value); setFields({ ...fields, password: undefined }); setError(null); }} />
          <button type="button" aria-label={fa ? "نمایش رمز عبور" : "Show password"} aria-pressed={show} onClick={() => setShow(!show)}>
            {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
          </button>
        </div>
        {fields.password && <p id={passwordId + "-e"} className="bd-field-error" role="alert">{fields.password}</p>}
      </div>
      {error && <p className="bd-error" role="alert">{error}</p>}
      <p className="bd-hint"><Link href="/forgot-password">{t("login.password.forgot")}</Link></p>
      <AuthTerms id={emailId + "-terms"} />
      <button type="submit" aria-describedby={emailId + "-terms"} className="bd-btn bd-btn--solid bd-btn--block" disabled={busy}>
        {busy ? t("login.email.sending") : t("login.email.submit")}
      </button>
      <div className="bd-auth__more">
        <button type="button" className="bd-linkbtn"
          onClick={() => { setUsePhone(!usePhone); setIdentifier(""); setFields({}); setError(null); identifierInput.current?.focus(); }}>
          {usePhone ? fa ? "ورود با ایمیل و رمز عبور" : "Use email and password" : fa ? "ورود با شماره و رمز عبور" : "Use phone number and password"}
        </button>
        {onCreateAccount && <button type="button" className="bd-linkbtn" onClick={onCreateAccount}>{t("login.password.signup")}</button>}
        {onBack && <button type="button" className="bd-linkbtn" onClick={onBack}>{t("login.email.back")}</button>}
      </div>
    </form>
  );
}
