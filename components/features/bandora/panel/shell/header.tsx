import { useLocation } from "react-router-dom";
import { useT } from "@/src/i18n";
import { useAuth } from "@/src/auth/auth-provider";
import { useFrame } from "@/components/features/bandora/panel/shell/frame-context";
import { pageTitleKey } from "@/components/features/bandora/panel/shell/nav-items";
import { ExamCountdown } from "@/components/features/bandora/panel/shell/exam-countdown";
import { StreakBadge } from "@/components/features/bandora/panel/shell/streak-badge";
import { NotificationsBell } from "@/components/features/bandora/panel/shell/notifications-bell";
import { AvatarMenu } from "@/components/features/bandora/panel/shell/avatar-menu";

/** Greeting on home, the page title elsewhere. Profile lives in More. */
export function Header() {
  const { t } = useT();
  const { pathname } = useLocation();
  const { me } = useAuth();
  const { data, loading } = useFrame();
  const home = pathname === "/app" || pathname === "/app/";

  return (
    <header className="bd-header">
      <div className="bd-header__title">
        <h1 className="bd-header__h1">{t(pageTitleKey(pathname))}</h1>
        {home && me?.user.firstName ? <p className="bd-header__greeting">{t("home.title", { name: me.user.firstName })}</p> : null}
        {!home && data ? <ExamCountdown countdown={data.examCountdown} /> : null}
      </div>
      <div className="bd-header__tools">
        {data ? <StreakBadge streak={data.streak} /> : loading ? <span className="bd-skel bd-skel--chip" aria-hidden /> : null}
        <NotificationsBell />
        <AvatarMenu />
      </div>
    </header>
  );
}
