import { useId, useState, type FormEvent } from "react";
import { api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { normalizePhone } from "@/src/lib/phone";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import Link from "@/components/link";

type PasswordSignupProps = {
  onSignIn: () => void;
};

/** Signup used while SMS.ir OTP is not configured. The phone stays unverified. */
export function PasswordSignup({ onSignIn }: PasswordSignupProps) {
  const i18n = useT();
  const { t, locale } = i18n;
  const { refresh } = useAuth();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = { name: useId(), phone: useId(), password: useId() };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const normalised = normalizePhone(phone);
    if (fullName.trim() === "" || !normalised || password.length < 8) {
      setError(t("login.signup.invalid"));
      return;
    }
    if (!accepted) {
      setError(t("login.profile.acceptRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post("/api/auth/password/register", {
        fullName: fullName.trim(),
        phone: normalised,
        password,
        acceptedLegal: true,
      });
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
        <label htmlFor={ids.name}>{t("login.profile.full")}</label>
        <input id={ids.name} className="bd-input" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} />
      </div>
      <div className="bd-field">
        <label htmlFor={ids.phone}>{t("login.phone.label")}</label>
        <input id={ids.phone} className="bd-input bd-input--ltr" dir="ltr" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
      </div>
      <div className="bd-field">
        <label htmlFor={ids.password}>{t("login.email.password")}</label>
        <input id={ids.password} className="bd-input bd-input--ltr" dir="ltr" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        <p className="bd-muted">{t("login.signup.passwordHint")}</p>
      </div>
      <div className="bd-field">
        <label className="bd-check">
          <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
          <span>
            {locale === "fa" ? "با این موارد موافقم: " : "I agree to the following: "}
            <Link href="/terms">{t("legal.terms.title")}</Link>
            {" · "}
            <Link href="/privacy">{t("legal.privacy.title")}</Link>
            {" · "}
            <Link href="/refund">{t("legal.refund.title")}</Link>
          </span>
        </label>
      </div>
      {error ? <p className="bd-alert" role="alert">{error}</p> : null}
      <button type="submit" className="bd-btn bd-btn--solid bd-btn--block" disabled={busy}>
        {busy ? t("common.saving") : t("login.signup.submit")}
      </button>
      <div className="bd-auth__more">
        <button type="button" className="bd-linkbtn" onClick={onSignIn}>{t("login.signup.haveAccount")}</button>
      </div>
</form>
  );
}
