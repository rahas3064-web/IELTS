import { useRef, useState } from "react";
import { WarningCircle as AlertCircle } from "@/src/design-system/icons/phosphor";
import { ApiClientError, api } from "@/src/lib/api-client";
import { smsRequestError } from "./sms-request-error";
import { errorText } from "@/src/lib/error-message";
import { useAuth } from "@/src/auth/auth-provider";
import { formatClock, useT } from "@/src/i18n";
import { OtpBoxes } from "@/components/features/bandora/panel/auth/otp-boxes";
import { useCountdown } from "@/components/features/bandora/panel/auth/use-countdown";
import { resendSeconds } from "@/components/features/bandora/panel/auth/phone-step";
import { AuthTerms } from "./auth-notes";

type VerifyResult = { signupToken?: string; recoveryToken?: string };

type OtpStepProps = {
  phone: string;
  initialSeconds: number;
  onChangePhone?: () => void;
  purpose: "login" | "signup" | "recovery" | "verify_phone";
  onVerified?: (result: VerifyResult) => void | Promise<void>;
};

export function OtpStep({ phone, initialSeconds, onChangePhone, purpose, onVerified }: OtpStepProps) {
  const i18n = useT();
  const { t, locale, digits } = i18n;
  const { refresh } = useAuth();
  const { remaining, restart } = useCountdown(initialSeconds);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const inFlight = useRef(false);

  async function verify(value: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<VerifyResult>("/api/auth/otp/verify", {
        phone, code: value, purpose, ...(purpose === "login" ? { acceptedLegal: true } : {}),
      });
      if (onVerified) await onVerified(result);
      else await refresh();
    } catch (failure) {
      setError(errorText(failure, i18n));
      setLocked(failure instanceof ApiClientError && failure.code === "otp_locked");
      setCode("");
      setResetKey((key) => key + 1);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function resend() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setCode("");
    try {
      const result = await api.post<{ ok: boolean; resendAfterSec?: number; resendAfter?: number }>("/api/auth/otp/request", { phone, purpose });
      if (!result.ok) throw new ApiClientError({ code: "sms_failed", status: 503 });
      restart(resendSeconds(result));
      setLocked(false);
      setResetKey((key) => key + 1);
    } catch (failure) {
      if (failure instanceof ApiClientError && failure.retryAfter !== null) restart(failure.retryAfter);
      setError(smsRequestError(failure, i18n));
      setLocked(failure instanceof ApiClientError && failure.code === "otp_locked");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => { event.preventDefault(); if (!locked && code.length === 5) void verify(code); }}>
      <p className="bd-sub" id="otp-sent">
        {t("login.otp.sent")} <span className="bd-num">{digits(phone)}</span>
      </p>
      <div className="bd-field bd-otp-field">
        <OtpBoxes
          value={code}
          onChange={setCode}
          disabled={busy || locked}
          invalid={error !== null}
          resetKey={resetKey}
          describedBy={error ? "otp-sent otp-problem" : "otp-sent"}
        />
        <p className="bd-sr" aria-live="polite">{busy ? t("login.otp.checking") : ""}</p>
        {error ? (
          <p id="otp-problem" className="bd-error" role="alert">
            <AlertCircle size={16} aria-hidden />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
      {(purpose === "login" || purpose === "signup") && <AuthTerms id="otp-terms" />}
      <button type="submit" className="bd-btn bd-btn--solid bd-btn--block" disabled={busy || locked || code.length !== 5}
        aria-describedby={purpose === "login" || purpose === "signup" ? "otp-terms" : undefined}>
        {locale === "fa" ? "تأیید کد" : "Verify code"}
      </button>
      <div className="bd-auth__row">
        {remaining > 0 ? (
          <p className="bd-muted" aria-live="off">
            {t("login.otp.resendIn", { time: formatClock(remaining, locale) })}
          </p>
        ) : (
          <button type="button" className="bd-linkbtn" onClick={() => void resend()} disabled={busy}>
            {locale === "fa" ? "ارسال مجدد کد" : "Resend code"}
          </button>
        )}
        {onChangePhone ? (
          <button type="button" className="bd-linkbtn" onClick={onChangePhone} disabled={busy}>
            {t("login.otp.changePhone")}
          </button>
        ) : null}
      </div>
    </form>
  );
}
