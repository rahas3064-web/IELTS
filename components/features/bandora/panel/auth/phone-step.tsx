import { useId, useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";
import { api } from "@/src/lib/api-client";
import { errorText, fieldErrorText } from "@/src/lib/error-message";
import { normalizePhone } from "@/src/lib/phone";
import { useT } from "@/src/i18n";
import { AuthTerms } from "./auth-notes";

const DEFAULT_RESEND_SECONDS = 60;

type OtpRequestResult = { ok: boolean; resendAfterSec?: number; resendAfter?: number };

export const resendSeconds = (result: OtpRequestResult | null): number =>
  result?.resendAfterSec ?? result?.resendAfter ?? DEFAULT_RESEND_SECONDS;

type PhoneStepProps = {
  initialPhone?: string;
  onSent: (phone: string, resendAfterSec: number) => void;
  purpose: "login" | "recovery";
};

export function PhoneStep({ initialPhone = "", onSent, purpose }: PhoneStepProps) {
  const i18n = useT();
  const { t, locale } = i18n;
  const [raw, setRaw] = useState(initialPhone);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  const errorId = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const phone = normalizePhone(raw);
    if (!phone) {
      setError(t("login.phone.invalid"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<OtpRequestResult>("/api/auth/otp/request", { phone, purpose });
      onSent(phone, resendSeconds(result));
    } catch (failure) {
      setError(fieldErrorText(failure, "phone", i18n) ?? errorText(failure, i18n));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="bd-field">
        <label htmlFor={inputId}>{locale === "fa" ? "شماره موبایل حساب" : "Mobile number on your account"}</label>
        <input
          id={inputId}
          className="bd-input bd-input--ltr"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          dir="ltr"
          placeholder={t("login.phone.placeholder")}
          value={raw}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            setRaw(event.target.value);
            setError(null);
          }}
        />
        {error ? (
          <p id={errorId} className="bd-error" role="alert">
            <AlertCircle size={16} strokeWidth={1.6} aria-hidden />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
      {purpose === "login" && <AuthTerms id={`${inputId}-terms`} />}
      <button type="submit" aria-describedby={purpose === "login" ? `${inputId}-terms` : undefined} className="bd-btn bd-btn--solid bd-btn--block" disabled={busy}>
        {busy ? t("login.phone.sending") : locale === "fa" ? "دریافت کد تأیید" : "Send verification code"}
      </button>
    </form>
  );
}
