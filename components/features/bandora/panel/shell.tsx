import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import { BottomNav } from "@/components/features/bandora/panel/shell/bottom-nav";
import { SetPasswordDialog } from "@/components/features/bandora/panel/shell/set-password-dialog";
import { FrameProvider } from "@/components/features/bandora/panel/shell/frame-context";
import { Header } from "@/components/features/bandora/panel/shell/header";
import { MoreSheet } from "@/components/features/bandora/panel/shell/more-sheet";
import { pageTitleKey } from "@/components/features/bandora/panel/shell/nav-items";
import { Sidebar } from "@/components/features/bandora/panel/shell/sidebar";
import { LegalLinks } from "@/components/features/bandora/legal/document";
import { PhoneVerifyGate } from "@/components/features/bandora/panel/auth/phone-verify-gate";

import "./visual-recovery.css";
import "./floating-shell.css";

function Frame() {
  const { t, locale } = useT();
  const { me } = useAuth();
  const { pathname } = useLocation();
  const [more, setMore] = useState(false);
  const title = t(pageTitleKey(pathname));
  const lesson = pathname.startsWith("/app/lesson-executions/");

  useEffect(() => {
    const previous = document.title;
    document.title = `${t("app.name")} | ${title}`;
    return () => {
      document.title = previous;
    };
  }, [t, title]);

  // The More sheet belongs to the page it was opened on.
  useEffect(() => setMore(false), [pathname]);

  return (
    <div className="bd-shell bd-editorial-shell" data-lesson={lesson || undefined} data-shell-layout={lesson ? undefined : "floating"} data-editorial data-editorial-locale={locale}>
      <a className="bd-skip" href="#content">{t("nav.skip")}</a>
      <div className="bd-shell__body">
        {!lesson && <Sidebar />}
        <div className="bd-workspace">
          {!lesson && <Header />}
          <main id="content" className="bd-main" tabIndex={-1}>
            <PhoneVerifyGate>
              <Outlet />
            </PhoneVerifyGate>
            {!lesson && <LegalLinks />}
          </main>
        </div>
      </div>
      {me && me.user.hasPassword === false ? <SetPasswordDialog /> : null}
      {!lesson && <BottomNav onMore={() => setMore(true)} />}
      {!lesson && <MoreSheet open={more} onClose={() => setMore(false)} />}
    </div>
  );
}

/** The signed-in panel frame (sidebar, header, bottom bar). Pages render in the Outlet. */
export function AppShell() {
  return (
    <FrameProvider>
      <Frame />
    </FrameProvider>
  );
}
