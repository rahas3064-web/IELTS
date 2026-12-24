import { useLocation } from "react-router-dom";
import { useT } from "@/src/i18n";
import { useFrame } from "@/components/features/bandora/panel/shell/frame-context";
import { pageTitleKey } from "@/components/features/bandora/panel/shell/nav-items";
import { ExamCountdown } from "@/components/features/bandora/panel/shell/exam-countdown";
import { StreakBadge } from "@/components/features/bandora/panel/shell/streak-badge";
import { NotificationsBell } from "@/components/features/bandora/panel/shell/notifications-bell";
import { AvatarMenu } from "@/components/features/bandora/panel/shell/avatar-menu";

export function Header() {
  const { t } = useT();
  const { pathname } = useLocation();
  const { data, loading } = useFrame();
  const home = pathname === "/app" || pathname === "/app/";
  const path = /^\/app\/learning-path\/?$/.test(pathname);

  return (
    <header className="bd-header">
      <div className="bd-header__title">
        <h1 className="bd-header__h1">{t(pageTitleKey(pathname))}</h1>
        {!home && !path && data ? <ExamCountdown countdown={data.examCountdown} /> : null}
      </div>
      <div className="bd-header__tools">
        {!home && (data ? <StreakBadge streak={data.streak} /> : loading ? <span className="bd-skel bd-skel--chip" aria-hidden /> : null)}
        <NotificationsBell />
        <AvatarMenu silhouette={home} />
      </div>
    </header>
  );
}
