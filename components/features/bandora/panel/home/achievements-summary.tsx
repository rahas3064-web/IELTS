import { useT } from "@/src/i18n";
import type { FrameData } from "@/components/features/bandora/panel/shell/frame-context";
import { StreakBadge } from "@/components/features/bandora/panel/shell/streak-badge";
import { EmptyState } from "@/components/features/bandora/panel/ui/states";

/** Dashboard summary: current streak, real XP, and the latest unlock. Nothing is filled in. */
export function AchievementsSummary({
  streak, xp, badge,
}: {
  streak: FrameData["streak"] | undefined;
  xp: FrameData["xp"];
  badge: FrameData["latestBadge"];
}) {
  const { t, digits, locale } = useT();
  const showStreak = Boolean(streak && streak.current > 0);
  const showXp = xp != null;
  const showBadge = badge != null;
  return (
    <section className="bd-card" aria-labelledby="home-achievements-title">
      <h2 id="home-achievements-title" className="bd-title">{t("home.achievementsTitle")}</h2>
      {showStreak && streak ? <StreakBadge streak={streak} /> : null}
      {showXp && xp ? <p className="bd-num">{t("home.xp", { n: digits(xp.total) })}</p> : null}
      {showBadge && badge ? <p>{locale === "fa" ? badge.titleFa : badge.titleEn}</p> : null}
      {!showStreak && !showXp && !showBadge ? <EmptyState message={t("home.achievementsEmpty")} /> : null}
    </section>
  );
}
