import { useState, type FormEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ApiClientError, api } from "@/src/lib/api-client";
import { errorText, fieldErrorText } from "@/src/lib/error-message";
import { normalizePhone } from "@/src/lib/phone";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import { Logo } from "@/components/features/bandora/panel/ui/logo";
import { OtpStep } from "@/components/features/bandora/panel/auth/otp-step";
import { PasswordSignup } from "@/components/features/bandora/panel/auth/password-signup";
import { GuestLocaleToggle } from "@/src/auth/guest-locale";
import { LegalLinks } from "@/components/features/bandora/legal/document";
import { readSignupHandoff } from "@/src/auth/signup-handoff";
import { useSmsOtp } from "@/src/auth/use-sms-otp";
import Link from "@/components/link";

type Draft = {
  firstName: string;
  lastName: string;
  phone: string;
  referral: string;
  accepted: boolean;
};

type Step = { name: "details"; draft: Draft } | { name: "otp"; draft: Draft; seconds: number };

const emptyDraft = (referral: string): Draft => ({
  firstName: "",
  lastName: "",
  phone: "",
  referral,
  accepted: false,
});

/** `/signup`: name and phone, then only the SMS code. Password signup stays for when SMS is off. */
export function SignupPage() {
  const i18n = useT();
  const { t } = i18n;
  const { refresh } = useAuth();
  const smsOtp = useSmsOtp();
  const navigate = useNavigate();
  const location = useLocation();
  const handed = readSignupHandoff(location.state);
  const [params] = useSearchParams();
  const referral = (params.get("ref") ?? "").trim().toUpperCase().slice(0, 64);
  const [verifiedToken, setVerifiedToken] = useState<string | null>(handed?.signupToken ?? null);
  const [step, setStep] = useState<Step>({
    name: "details",
    draft: { ...emptyDraft(referral), phone: handed?.phone ?? "" },
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || step.name !== "details") return;
    const draft = step.draft;
    const phone = normalizePhone(draft.phone);
    if (draft.firstName.trim() === "" || draft.lastName.trim() === "" || !phone) {
      setError(t("login.signup.details"));
      return;
    }
    if (!draft.accepted) {
      setError(t("login.profile.acceptRequired"));
      return;
    }
    if (verifiedToken) {
      await registerWith(verifiedToken, { ...draft, phone });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<{ resendAfterSec?: number; resendAfter?: number }>("/api/auth/otp/request", { phone });
      const seconds = result.resendAfterSec ?? result.resendAfter ?? 60;
      setStep({ name: "otp", draft: { ...draft, phone }, seconds });
    } catch (failure) {
      const wait = failure instanceof ApiClientError && failure.code === "rate_limited" ? failure.retryAfter : null;
      if (wait !== null && wait <= 60) setStep({ name: "otp", draft: { ...draft, phone }, seconds: wait });
      else setError(fieldErrorText(failure, "phone", i18n) ?? errorText(failure, i18n));
    } finally {
      setBusy(false);
    }
  }

  async function registerWith(signupToken: string, draft: Draft) {
    setBusy(true);
    setError(null);
    try {
      await api.post("/api/auth/register", {
        signupToken,
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        acceptedLegal: true,
        ...(draft.referral.trim() ? { referralCode: draft.referral.trim() } : {}),
      });
      await refresh();
    } catch (failure) {
      const expired = failure instanceof ApiClientError && failure.status === 400 && failure.details?.field === "signupToken";
      if (expired || (failure instanceof ApiClientError && failure.status === 401)) {
        setVerifiedToken(null);
        setError(t("login.profile.expired"));
        setStep({ name: "details", draft });
        return;
      }
      setError(errorText(failure, i18n));
    } finally {
      setBusy(false);
    }
  }

  async function finish(signupToken: string) {
    if (step.name !== "otp") return;
    const draft = step.draft;
    try {
      await api.post("/api/auth/register", {
        signupToken,
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        acceptedLegal: true,
        ...(draft.referral.trim() ? { referralCode: draft.referral.trim() } : {}),
      });
      await refresh();
    } catch (failure) {
      if (failure instanceof ApiClientError && failure.status === 401) {
        toast(t("login.profile.expired"));
        setStep({ name: "details", draft });
        return;
      }
      setError(errorText(failure, i18n));
      setStep({ name: "details", draft });
    }
  }

  return (
    <main className="bd-auth">
      <GuestLocaleToggle />
      <Logo href="/" />
      <section className="bd-card bd-auth__card" aria-labelledby="signup-title">
        <h1 id="signup-title" className="bd-title">
          {t(step.name === "otp" ? "login.otp.title" : "login.signup.title")}
        </h1>
        {smsOtp === null ? <p className="bd-muted">{t("login.loading")}</p> : null}
        {smsOtp === false ? <PasswordSignup onSignIn={() => navigate("/login")} /> : null}
        {smsOtp === true && step.name === "details" ? (
          <form onSubmit={send} noValidate>
            <div className="bd-field">
              <label htmlFor="signup-first">{t("login.profile.first")}</label>
              <input id="signup-first" className="bd-input" autoComplete="given-name" value={step.draft.firstName} onChange={(event) => setStep({ name: "details", draft: { ...step.draft, firstName: event.target.value } })} />
            </div>
            <div className="bd-field">
              <label htmlFor="signup-last">{t("login.profile.last")}</label>
              <input id="signup-last" className="bd-input" autoComplete="family-name" value={step.draft.lastName} onChange={(event) => setStep({ name: "details", draft: { ...step.draft, lastName: event.target.value } })} />
            </div>
            <div className="bd-field">
              <label htmlFor="signup-phone">{t("login.phone.label")}</label>
              <input id="signup-phone" className="bd-input bd-input--ltr" dir="ltr" type="tel" autoComplete="tel" readOnly={verifiedToken !== null} value={step.draft.phone} onChange={(event) => setStep({ name: "details", draft: { ...step.draft, phone: event.target.value } })} />
              {verifiedToken ? (
                <button type="button" className="bd-linkbtn" onClick={() => setVerifiedToken(null)}>{t("login.otp.changePhone")}</button>
              ) : null}
            </div>
            <div className="bd-field">
              <label className="bd-check">
                <input type="checkbox" checked={step.draft.accepted} onChange={(event) => setStep({ name: "details", draft: { ...step.draft, accepted: event.target.checked } })} />
                <span>
                  {t("login.profile.acceptBefore")}{" "}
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
              {busy ? t("login.phone.sending") : verifiedToken ? t("login.signup.submit") : t("login.phone.submit")}
            </button>
          </form>
        ) : null}
        {smsOtp === true && step.name === "otp" ? (
          <>
            {error ? <p className="bd-alert" role="alert">{error}</p> : null}
            <OtpStep
              phone={step.draft.phone}
              initialSeconds={step.seconds}
              onChangePhone={() => { setError(null); setStep({ name: "details", draft: step.draft }); }}
              onNeedsProfile={(token) => void finish(token)}
            />
          </>
        ) : null}
        {step.name === "details" ? <p className="bd-auth__more"><Link href="/login">{t("login.email.submit")}</Link></p> : null}
      </section>
      <LegalLinks />
    </main>
  );
}
