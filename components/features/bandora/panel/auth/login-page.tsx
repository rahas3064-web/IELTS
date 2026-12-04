import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { readSignupHandoff } from "@/src/auth/signup-handoff";
import { useT } from "@/src/i18n";
import { Logo } from "@/components/features/bandora/panel/ui/logo";
import { PhoneStep } from "@/components/features/bandora/panel/auth/phone-step";
import { OtpStep } from "@/components/features/bandora/panel/auth/otp-step";
import { EmailLogin } from "@/components/features/bandora/panel/auth/email-login";
import { GuestLocaleToggle } from "@/src/auth/guest-locale";
import { LegalLinks } from "@/components/features/bandora/legal/document";
import { useSmsOtp } from "@/src/auth/use-sms-otp";
import Link from "@/components/link";

type Step =
  | { name: "phone"; phone: string }
  | { name: "otp"; phone: string; seconds: number };

/** `/login` is sign-in only. New numbers continue on `/signup`. */
export function LoginPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const smsOtp = useSmsOtp();
  function continueSignup(signupToken: string, phone: string) {
    const handoff = readSignupHandoff({ signupToken, phone });
    if (!handoff) return;
    navigate("/signup", { state: handoff });
  }
  const [method, setMethod] = useState<"otp" | "password">("otp");
  const [step, setStep] = useState<Step>({ name: "phone", phone: "" });

  return (
    <main className="bd-auth">
      <GuestLocaleToggle />
      <Logo href="/" />
      <section className="bd-card bd-auth__card" aria-labelledby="login-title">
        <p className="bd-kicker">{t("login.kicker")}</p>
        <h1 id="login-title" className="bd-title">{t(method === "password" || smsOtp === false ? "login.password.title" : step.name === "otp" ? "login.otp.title" : "login.title")}</h1>
        {smsOtp === true ? (
          <div className="bd-chips" role="group">
            <button type="button" className="bd-chip" aria-pressed={method === "otp"} onClick={() => setMethod("otp")}>{t("login.method.otp")}</button>
            <button type="button" className="bd-chip" aria-pressed={method === "password"} onClick={() => setMethod("password")}>{t("login.method.password")}</button>
          </div>
        ) : null}
        {smsOtp === null ? <p className="bd-muted">{t("login.loading")}</p> : null}
        {smsOtp === false || method === "password" ? <EmailLogin /> : null}
        {smsOtp === true && method === "otp" && step.name === "phone" ? (
          <PhoneStep
            initialPhone={step.phone}
            onSent={(phone, seconds) => setStep({ name: "otp", phone, seconds })}
            onUseEmail={() => setMethod("password")}
            onNeedsProfile={(token, phone) => continueSignup(token, phone)}
          />
        ) : null}
        {smsOtp === true && method === "otp" && step.name === "otp" ? (
          <OtpStep
            phone={step.phone}
            initialSeconds={step.seconds}
            onChangePhone={() => setStep({ name: "phone", phone: step.phone })}
            onNeedsProfile={(token) => continueSignup(token, step.phone)}
          />
        ) : null}
        <p className="bd-auth__more"><Link href="/signup">{t("login.signup.link")}</Link></p>
      </section>
      <LegalLinks />
    </main>
  );
}
