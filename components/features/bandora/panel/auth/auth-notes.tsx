import Link from "@/components/link";
import { useT } from "@/src/i18n";

export function AuthTerms({ id }: { id?: string }) {
  const { locale } = useT();
  return (
    <p id={id} className="bd-hint">
      {locale === "fa" ? (
        <>با ورود یا ثبت‌نام، <Link href="/terms" target="_blank" rel="noopener noreferrer">قوانین و مقررات بندورا</Link> را می‌پذیرید.</>
      ) : (
        <>By signing in or creating an account, you agree to <Link href="/terms" target="_blank" rel="noopener noreferrer">Bandora’s Terms of Use</Link>.</>
      )}
    </p>
  );
}

export function AuthSupport() {
  const { locale } = useT();
  return (
    <p className="bd-auth__more">
      <span>
        {locale === "fa" ? "برای ورود به حساب کاربری مشکل دارید؟ " : "Having trouble signing in? "}
        <a href="mailto:rahas3064@gmail.com">{locale === "fa" ? "با پشتیبانی تماس بگیرید." : "Contact support."}</a>
      </span>
    </p>
  );
}

export function SmsUnavailable() {
  const { locale } = useT();
  return <p className="bd-alert" role="status">{locale === "fa" ? "ارسال کد پیامکی فعلاً در دسترس نیست." : "Text message verification is currently unavailable."}</p>;
}
