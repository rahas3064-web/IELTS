import { useTheme } from "next-themes";
import { learnerPalette } from "./learner-palette";
import type { ReactNode } from "react";
import { useDocumentLocale, useT } from "@/src/i18n";
import "@/components/features/bandora/fonts.css";
import "@/components/features/bandora/panel/panel.css";

/** Root of every login, onboarding and panel screen: tokens, fonts, `lang` and `dir` from the user's locale. */
export function AppFrame({ children }: { children: ReactNode }) {
  const { locale, dir } = useT();
  const { resolvedTheme } = useTheme();
  useDocumentLocale(locale);
  return (
    <div className="bd-app bd-learner" style={learnerPalette(resolvedTheme === "dark" ? "dark" : "light")} data-palette="cool" data-locale={locale} dir={dir} lang={locale}>
      {children}
    </div>
  );
}
