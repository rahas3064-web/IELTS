import { AccountScreen } from "./account-screen";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Link from "@/components/link";
import { LegalLinks } from "@/components/features/bandora/legal/document";
import { Logo } from "@/components/features/bandora/panel/ui/logo";
import { GuestLocaleToggle } from "@/src/auth/guest-locale";
import { useSmsOtp } from "@/src/auth/use-sms-otp";
import { useT } from "@/src/i18n";
import { api } from "@/src/lib/api-client";
import { AuthSupport, SmsUnavailable } from "./auth-notes";
import { CredentialsForm } from "./credentials-form";
import { OtpStep } from "./otp-step";
import { PhoneStep } from "./phone-step";

export function ForgotPasswordPage() {
  const { t, locale } = useT();
  const navigate = useNavigate();
  const smsOtp = useSmsOtp();
  const [phone, setPhone] = useState("");
  const [seconds, setSeconds] = useState<number | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const fa = locale === "fa";

  return (
    <AccountScreen>
      <GuestLocaleToggle />
      <Logo href="/" />
      <section className="bd-card bd-auth__card" aria-labelledby="recovery-title">
        <h1 id="recovery-title" className="bd-title">{fa ? "بازیابی رمز عبور" : "Reset your password"}</h1>
        {smsOtp === null && <p role="status">{t("login.loading")}</p>}
        {smsOtp === false && <SmsUnavailable />}
        {smsOtp === true && !token && (seconds === null ? (
          <PhoneStep initialPhone={phone} purpose="recovery" onSent={(number, wait) => { setPhone(number); setSeconds(wait); }} />
        ) : (
          <OtpStep phone={phone} purpose="recovery" initialSeconds={seconds} onChangePhone={() => setSeconds(null)} onVerified={({ recoveryToken }) => {
            if (recoveryToken) setToken(recoveryToken);
          }} />
        ))}
        {token && (
          <>
            <CredentialsForm onSubmit={async ({ password, confirmation }) => {
              await api.post("/api/auth/password/reset", { password, confirmation, recoveryToken: token });
              navigate("/login", { replace: true, state: { passwordReset: true } });
            }} />
            <p className="bd-auth__more">
              <button type="button" className="bd-linkbtn" onClick={() => { setToken(null); setSeconds(null); }}>
                {fa ? "دریافت کد جدید" : "Request a new code"}
              </button>
            </p>
          </>
        )}
        <p className="bd-auth__more"><Link href="/login">{fa ? "بازگشت به ورود" : "Back to sign in"}</Link></p>
        <AuthSupport />
      </section>
      <LegalLinks />
    </AccountScreen>
  );
}
