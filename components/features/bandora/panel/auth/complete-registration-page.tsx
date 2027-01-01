import { AccountScreen } from "./account-screen";
import { LegalLinks } from "@/components/features/bandora/legal/document";
import { Logo } from "@/components/features/bandora/panel/ui/logo";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import { api } from "@/src/lib/api-client";
import { CredentialsForm } from "./credentials-form";

export function CompleteRegistrationPage() {
  const { locale } = useT();
  const { refresh, logout } = useAuth();
  const fa = locale === "fa";
  return (
    <AccountScreen>
      <Logo href="/" />
      <section className="bd-card bd-auth__card" aria-labelledby="completion-title">
        <h1 id="completion-title" className="bd-title">{fa ? "تکمیل ثبت‌نام" : "Complete your registration"}</h1>
        <p className="bd-sub">{fa ? "برای ورودهای بعدی، ایمیل و رمز عبور تعیین کنید." : "Set an email address and password for future sign-ins."}</p>
        <CredentialsForm collectEmail onSubmit={async (credentials) => {
          await api.post("/api/auth/complete-registration", credentials);
          await refresh();
        }} />
        <p className="bd-auth__more">
          <button type="button" className="bd-linkbtn" onClick={() => void logout()}>{fa ? "خروج از حساب" : "Sign out"}</button>
        </p>
      </section>
      <LegalLinks />
    </AccountScreen>
  );
}
