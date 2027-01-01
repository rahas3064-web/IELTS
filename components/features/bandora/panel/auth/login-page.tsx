import { AccountScreen } from "./account-screen";
import { useState } from "react";
import { useLocation } from "react-router-dom";
import Link from "@/components/link";
import { LegalLinks } from "@/components/features/bandora/legal/document";
import { Logo } from "@/components/features/bandora/panel/ui/logo";
import { GuestLocaleToggle } from "@/src/auth/guest-locale";
import { useSmsOtp } from "@/src/auth/use-sms-otp";
import { useT } from "@/src/i18n";
import { AuthSupport, SmsUnavailable } from "./auth-notes";
import { EmailLogin } from "./email-login";
import { OtpStep } from "./otp-step";
import { PhoneStep } from "./phone-step";

export function LoginPage() {
  const { t, locale } = useT();
  const { state } = useLocation();
  const smsOtp = useSmsOtp();
  const [useCode, setUseCode] = useState(false);
  const [phone, setPhone] = useState("");
  const [seconds, setSeconds] = useState<number | null>(null);

  return (
    <AccountScreen>
      <GuestLocaleToggle />
      <Logo href="/" />
      <section className="bd-card bd-auth__card" aria-labelledby="login-title">
        <h1 id="login-title" className="bd-title">{t("login.email.submit")}</h1>
        {state?.passwordReset === true && !useCode && (
          <p role="status">{locale === "fa" ? "رمز عبور تغییر کرد. با رمز جدید وارد شوید." : "Your password was changed. Sign in with your new password."}</p>
        )}
        {!useCode && <EmailLogin />}
        {useCode && smsOtp === null && <p role="status">{t("login.loading")}</p>}
        {useCode && smsOtp === false && <SmsUnavailable />}
        {useCode && smsOtp === true && (seconds === null ? (
          <PhoneStep initialPhone={phone} purpose="login" onSent={(number, wait) => { setPhone(number); setSeconds(wait); }} />
        ) : (
          <OtpStep phone={phone} purpose="login" initialSeconds={seconds} onChangePhone={() => setSeconds(null)} />
        ))}
        <p className="bd-auth__more">
          <button type="button" className="bd-linkbtn" onClick={() => setUseCode(!useCode)}>
            {useCode
              ? locale === "fa" ? "ورود با ایمیل و رمز عبور" : "Sign in with email and password"
              : locale === "fa" ? "ورود با کد پیامکی" : "Sign in with a one-time code"}
          </button>
        </p>
        <p className="bd-auth__more"><Link href="/signup">{t("login.signup.link")}</Link></p>
        <AuthSupport />
      </section>
      <LegalLinks />
    </AccountScreen>
  );
}
