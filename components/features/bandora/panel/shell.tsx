import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import { BottomNav } from "@/components/features/bandora/panel/shell/bottom-nav";
import { EmailCard } from "@/components/features/bandora/panel/shell/email-card";
import { SetPasswordDialog } from "@/components/features/bandora/panel/shell/set-password-dialog";
import { FrameProvider } from "@/components/features/bandora/panel/shell/frame-context";
import { Header } from "@/components/features/bandora/panel/shell/header";
import { MoreSheet } from "@/components/features/bandora/panel/shell/more-sheet";
import { pageTitleKey } from "@/components/features/bandora/panel/shell/nav-items";
import { Sidebar } from "@/components/features/bandora/panel/shell/sidebar";
import { LegalLinks } from "@/components/features/bandora/legal/document";
import { PhoneVerifyGate } from "@/components/features/bandora/panel/auth/phone-verify-gate";

function Frame() {
  const { t } = useT();
  const { me } = useAuth();
  const { pathname } = useLocation();
  const [more, setMore] = useState(false);
  const title = t(pageTitleKey(pathname));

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
    <div className="bd-shell">
      <a className="bd-skip" href="#content">{t("nav.skip")}</a>
      <Header onMore={() => setMore(true)} />
      <div className="bd-shell__body">
        <Sidebar />
        <main id="content" className="bd-main" tabIndex={-1}>
          <PhoneVerifyGate>
            <Outlet />
          </PhoneVerifyGate>
          <LegalLinks />
        </main>
      </div>
      {me && me.user.hasPassword === false ? <SetPasswordDialog /> : <EmailCard />}
      <BottomNav />
      <MoreSheet open={more} onClose={() => setMore(false)} />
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
