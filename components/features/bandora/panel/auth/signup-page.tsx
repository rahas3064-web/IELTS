import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import Link from "@/components/link";
import { LegalLinks } from "@/components/features/bandora/legal/document";
import { Logo } from "@/components/features/bandora/panel/ui/logo";
import { splitFullName } from "@/server/auth/full-name.js";
import { useAuth } from "@/src/auth/auth-provider";
import { GuestLocaleToggle } from "@/src/auth/guest-locale";
import { useSmsOtp } from "@/src/auth/use-sms-otp";
import { useT } from "@/src/i18n";
import { api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { normalizePhone } from "@/src/lib/phone";
import { AuthTerms, SmsUnavailable } from "./auth-notes";
import { OtpStep } from "./otp-step";
import { resendSeconds } from "./phone-step";

export function SignupPage() {
  const i18n = useT();
  const { t, locale } = i18n;
  const { refresh } = useAuth();
  const smsOtp = useSmsOtp();
  const [params] = useSearchParams();
  const referral = (params.get("ref") ?? "").trim().toUpperCase().slice(0, 64);
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [challenge, setChallenge] = useState<{ phone: string; seconds: number; names: NonNullable<ReturnType<typeof splitFullName>> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const names = splitFullName(fullName);
    const phone = normalizePhone(mobile);
    if (!names || !phone) {
      setError(!names ? t("login.signup.details") : t("login.phone.invalid"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<{ ok: boolean; resendAfterSec: number }>("/api/auth/otp/request", { phone, purpose: "signup" });
      setChallenge({ phone, seconds: resendSeconds(result), names });
    } catch (failure) {
      setError(errorText(failure, i18n));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="bd-auth rd-signup">
      <GuestLocaleToggle />
      <Logo href="/" />
      <section className="bd-card bd-auth__card" aria-labelledby="signup-title">
        <h1 id="signup-title" className="bd-title">{t(challenge ? "login.otp.title" : "login.signup.title")}</h1>
        {smsOtp === null && <p role="status">{t("login.loading")}</p>}
        {smsOtp === false && <SmsUnavailable />}
        {smsOtp === true && (challenge ? (
          <OtpStep
            purpose="signup"
            phone={challenge.phone}
            initialSeconds={challenge.seconds}
            onChangePhone={() => setChallenge(null)}
            onVerified={async ({ signupToken }) => {
              await api.post("/api/auth/register", {
                signupToken, ...challenge.names, locale, acceptedLegal: true,
                ...(referral ? { referralCode: referral } : {}),
              });
              await refresh();
            }}
          />
        ) : (
          <form onSubmit={send} noValidate>
            <div className="bd-field">
              <label htmlFor="signup-name">{t("login.profile.full")}</label>
              <input id="signup-name" className="bd-input" autoComplete="name" required value={fullName} onChange={(event) => setFullName(event.target.value)} />
            </div>
            <div className="bd-field">
              <label htmlFor="signup-phone">{t("login.phone.label")}</label>
              <input id="signup-phone" className="bd-input bd-input--ltr" dir="ltr" type="tel" autoComplete="tel" required value={mobile} onChange={(event) => setMobile(event.target.value)} />
            </div>
            {error && <p className="bd-alert" role="alert">{error}</p>}
            <AuthTerms id="signup-terms" />
            <button type="submit" className="bd-btn bd-btn--solid bd-btn--block" disabled={busy} aria-describedby="signup-terms">
              {busy ? t("login.phone.sending") : locale === "fa" ? "دریافت کد" : "Send verification code"}
            </button>
          </form>
        ))}
        <p className="bd-auth__more"><Link href="/login">{t("login.email.submit")}</Link></p>
      </section>
      <LegalLinks />
    </main>
  );
}
