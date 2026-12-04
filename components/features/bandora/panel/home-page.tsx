import { useState } from "react";
import Link from "@/components/link";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import { BdIcon, type BdIconName } from "@/components/features/bandora/panel/icons/bd-icon";
import { NodeSheet, type PathChapter, type PathNode } from "@/components/features/bandora/panel/home/node-sheet";
import { earnedDone, hasExamSignal, previewNodes } from "@/components/features/bandora/panel/home/path-preview";
import { ResultSummary } from "@/components/features/bandora/panel/home/result-summary";
import { AchievementsSummary } from "@/components/features/bandora/panel/home/achievements-summary";
import { TodayPlan } from "@/components/features/bandora/panel/home/today-plan";
import { WeekCalendar } from "@/components/features/bandora/panel/home/week-calendar";
import { useFrame, type FrameData } from "@/components/features/bandora/panel/shell/frame-context";
import { ExamCountdown } from "@/components/features/bandora/panel/shell/exam-countdown";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/features/bandora/panel/ui/states";

const KIND_ICON: Record<string, BdIconName> = {
  lesson: "node-lesson",
  practice: "node-practice",
  challenge: "node-challenge",
  review: "node-review",
  checkpoint: "node-checkpoint",
};

function bandLabel(value: number, digits: (value: string | number) => string) {
  const text = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return digits(text);
}

function currentNode(chapters: PathChapter[]): { node: PathNode; chapter: PathChapter } | null {
  for (const chapter of chapters) {
    if (chapter.locked) continue;
    const node = chapter.nodes.find((item) => item.state === "current");
    if (node) return { node, chapter };
  }
  return null;
}

function Station({
  node, mode, onOpen,
}: {
  node: PathNode;
  mode: FrameData["path"]["mode"];
  onOpen: () => void;
}) {
  const { t } = useT();
  const earned = earnedDone(mode, node.state);
  const face = node.premium && node.state === "locked" ? "premium-crown" : earned ? "check" : (KIND_ICON[node.kind] ?? "node-lesson");
  const state = earned ? "done" : node.state === "done" ? "open" : node.state;
  return (
    <li className="bd-path__item" data-state={state}>
      <button type="button" className="bd-path__hit" onClick={onOpen}>
        <span className="bd-node">
          <BdIcon name={face} size={24} />
        </span>
        <span className="bd-path__label">{t(`path.kind.${node.kind}`)}</span>
        {node.state === "current" ? <span className="bd-path__go">{t("path.start")}</span> : null}
      </button>
    </li>
  );
}

/** `/app`: dashboard sections. The path preview keeps the node sheet; the full chapter opens from its list. */
export function HomePage() {
  const i18n = useT();
  const { t, digits, locale } = i18n;
  const { me } = useAuth();
  const { data, loading, failed, refetch } = useFrame();
  const [open, setOpen] = useState<{ node: PathNode; chapter: PathChapter } | null>(null);
  const [listed, setListed] = useState<string | null>(null);

  if (!me || (loading && !data)) return <CardSkeleton />;
  if (failed && !data) {
    return <ErrorState message={t("home.frameError")} onRetry={() => void refetch()} />;
  }

  const needsPlacement = me.placementCompleted !== true;
  const chapters = (data?.path.chapters ?? []) as PathChapter[];
  const mode = data?.path.mode ?? "start";
  const premium = me.subscription.plan.startsWith("premium");
  const next = currentNode(chapters);
  const hero = chapters.find((chapter) => !chapter.locked) ?? chapters[0] ?? null;
  const heroDone = hero ? hero.nodes.filter((node) => earnedDone(mode, node.state) || node.state === "done").length : 0;
  const heroTotal = hero?.nodes.length ?? 0;
  const heroPercent = heroTotal === 0 ? 0 : Math.round((heroDone / heroTotal) * 100);
  const heroKinds = [...new Set((hero?.nodes ?? []).map((node) => t(`path.kind.${node.kind}`)))].join(locale === "fa" ? "، " : ", ");

  return (
    <div className="bd-home">
      <ResultSummary enabled={me.placementCompleted === true} />

      {hero ? (
        <section className="bd-home__hero" aria-labelledby="home-path-hero">
          <p className="bd-home__kicker">{t("home.pathMine")}</p>
          <h2 id="home-path-hero">{hero.titleFa ?? t("path.chapter", { n: digits(chapters.indexOf(hero) + 1), from: bandLabel(hero.from, digits), to: bandLabel(hero.to, digits) })}</h2>
          <span className="bd-home__chip">{hero.locked ? t("path.locked") : t("path.open")}</span>
          <div className="bd-home__bar" role="img" aria-label={t("home.pathTitle")}>
            <span style={{ width: `${heroPercent}%` }} />
          </div>
          {heroKinds ? <p className="bd-home__sub">{heroKinds}</p> : null}
        </section>
      ) : null}

      <section className="bd-card bd-card--lead" aria-labelledby="home-next-title">
        <p className="bd-home__kicker">{t("home.nextTitle")}</p>
        {needsPlacement ? (
          <>
            <h2 id="home-next-title" className="bd-home__action">{t("home.placementBanner.title")}</h2>
            <p className="bd-meta">{t("home.placementBanner.body")}</p>
            <Link href="/app/placement/intro" className="bd-btn bd-btn--solid">{t("home.placement")}</Link>
          </>
        ) : next ? (
          <>
            <h2 id="home-next-title" className="bd-home__action">{t(`path.kind.${next.node.kind}`)}</h2>
            <button type="button" className="bd-btn bd-btn--solid" onClick={() => setOpen(next)}>{t("path.start")}</button>
          </>
        ) : (
          <>
            <h2 id="home-next-title" className="bd-home__action">{t("home.nextTitle")}</h2>
            <EmptyState message={t("home.nextEmpty")} />
          </>
        )}
      </section>

      <div className="bd-home__pair">
        {data && Array.isArray(data.planToday?.tasks) ? <TodayPlan plan={data.planToday} /> : <section className="bd-card" aria-labelledby="home-plan-title"><h2 id="home-plan-title" className="bd-title">{t("home.planTitle")}</h2></section>}
        {data?.week?.days ? <WeekCalendar week={data.week} /> : (
          <section className="bd-card" aria-labelledby="home-week-title">
            <h2 id="home-week-title" className="bd-title">{t("home.weekTitle")}</h2>
          </section>
        )}
      </div>

      <div className="bd-home__pair">
        <section className="bd-card" aria-labelledby="home-exam-title">
          <h2 id="home-exam-title" className="bd-title">{t("home.examTitle")}</h2>
          {data && hasExamSignal(data.examCountdown) ? <ExamCountdown countdown={data.examCountdown} /> : <EmptyState message={t("countdown.set")} />}
        </section>
        <AchievementsSummary streak={data?.streak} xp={data?.xp ?? null} badge={data?.latestBadge ?? null} />
      </div>

      <section className="bd-card" aria-labelledby="home-path-title">
        <h2 id="home-path-title" className="bd-title">{t("home.pathTitle")}</h2>
        {chapters.length === 0 ? <EmptyState message={t("home.pathEmpty")} /> : chapters.map((chapter) => {
          const visible = listed === chapter.key || chapter.locked ? chapter.nodes : previewNodes(chapter.nodes);
          return (
            <div key={chapter.key} className="bd-unit" data-locked={chapter.locked ? "true" : "false"}>
              <div className="bd-unit__banner">
                <div>
                  <h2>{chapter.titleFa ?? t("path.chapter", { n: digits(1), from: bandLabel(chapter.from, digits), to: bandLabel(chapter.to, digits) })}</h2>
                  <p>{chapter.locked ? t("path.locked") : t("path.open")}</p>
                </div>
                {chapter.locked ? <BdIcon name="lock" size={24} /> : (
                  <button type="button" className="bd-unit__list" aria-expanded={listed === chapter.key} aria-label={t("path.list")} onClick={() => setListed(listed === chapter.key ? null : chapter.key)}>
                    <BdIcon name="list" size={24} />
                  </button>
                )}
              </div>
              {chapter.locked ? (
                chapter.nodes[0] ? <button type="button" className="bd-btn bd-btn--tonal" onClick={() => setOpen({ node: chapter.nodes[0], chapter })}>{t("path.locked")}</button> : null
              ) : (
                <ol className="bd-path">
                  {visible.map((node) => (
                    <Station key={node.id} node={node} mode={mode} onOpen={() => setOpen({ node, chapter })} />
                  ))}
                </ol>
              )}
            </div>
          );
        })}
      </section>

      {open ? <NodeSheet node={open.node} chapter={open.chapter} premium={premium} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
