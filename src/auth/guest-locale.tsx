import { createContext, useContext, type ReactNode } from "react";
import { useT, type Locale } from "@/src/i18n";

const GuestLocaleContext = createContext<((locale: Locale) => void) | null>(null);

export function GuestLocaleProvider({ onChange, children }: { onChange: (locale: Locale) => void; children: ReactNode }) {
  return <GuestLocaleContext.Provider value={onChange}>{children}</GuestLocaleContext.Provider>;
}

/** FA / EN for signed-out auth screens. The choice stays in memory, never in browser storage. */
export function GuestLocaleToggle() {
  const { t, locale } = useT();
  const setLocale = useContext(GuestLocaleContext);
  if (!setLocale) return null;
  return (
    <div className="bd-auth__locale" role="group" aria-label={t("login.locale.fa")}>
      <button type="button" className="bd-chip" aria-pressed={locale === "fa"} onClick={() => setLocale("fa")}>{t("login.locale.fa")}</button>
      <button type="button" className="bd-chip" aria-pressed={locale === "en"} onClick={() => setLocale("en")}>{t("login.locale.en")}</button>
    </div>
  );
}
