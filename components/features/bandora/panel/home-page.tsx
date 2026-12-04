import type { CSSProperties } from "react";
import Link from "@/components/link";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import { BdIcon, type BdIconName } from "@/components/features/bandora/panel/icons/bd-icon";
import { type PathChapter, type PathNode } from "@/components/features/bandora/panel/home/node-sheet";
import { earnedDone, pathSlot } from "@/components/features/bandora/panel/home/path-preview";
import { useFrame, type FrameData } from "@/components/features/bandora/panel/shell/frame-context";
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

function faceOf(node: PathNode, earned: boolean): BdIconName {
  if (node.state === "current") return KIND_ICON[node.kind] ?? "node-lesson";
  if (earned) return "check";
  if (node.premium) return "premium-crown";
  return "lock";
}

function Station({
  node, mode, index,
}: {
  node: PathNode;
  mode: FrameData["path"]["mode"];
  index: number;
}) {
  const { t } = useT();
  const earned = earnedDone(mode, node.state);
  const state = node.state === "current" ? "current" : earned ? "done" : "locked";
  const label = t(`path.kind.${node.kind}`);
  return (
    <li
      className="bd-path__item"
      data-state={state}
      style={{ "--slot": pathSlot(index) } as CSSProperties}
    >
      <Link href={`/app/learn/${node.id}`} className="bd-path__hit" aria-label={label}>
        {state === "current" ? <span className="bd-path__start">{t("path.start")}</span> : null}
        <span className="bd-node">
          <BdIcon name={faceOf(node, earned)} size={24} />
        </span>
      </Link>
    </li>
  );
}

/** `/app`: one banner and a winding path per chapter. Header and bottom nav stay outside this page. */
export function HomePage() {
  const i18n = useT();
  const { t, digits, locale } = i18n;
  const { me } = useAuth();
  const { data, loading, failed, refetch } = useFrame();

  if (!me || (loading && !data)) return <CardSkeleton />;
  if (failed && !data) {
    return <ErrorState message={t("home.frameError")} onRetry={() => void refetch()} />;
  }

  const chapters = (data?.path.chapters ?? []) as PathChapter[];
  const mode = data?.path.mode ?? "start";

  return (
    <div className="bd-home">
      {chapters.length === 0 ? <EmptyState message={t("home.pathEmpty")} /> : chapters.map((chapter, chapterIndex) => {
        const title = chapter.titleFa ?? t("path.chapter", {
          n: digits(chapterIndex + 1),
          from: bandLabel(chapter.from, digits),
          to: bandLabel(chapter.to, digits),
        });
        const kinds = [...new Set(chapter.nodes.map((node) => t(`path.kind.${node.kind}`)))].join(locale === "fa" ? "، " : ", ");
        return (
          <section key={chapter.key} className="bd-unit" data-locked={chapter.locked ? "true" : "false"}>
            <Link href={`/app/grammar/${encodeURIComponent(chapter.key)}`} className="bd-unit__banner">
              <span>
                <h2>{title}</h2>
                <p>{kinds || (chapter.locked ? t("path.locked") : t("path.open"))}</p>
              </span>
              <span className="bd-unit__book" aria-hidden="true">
                <BdIcon name="node-lesson" size={24} />
              </span>
            </Link>
            <ol className="bd-path">
              {chapter.nodes.map((node, index) => (
                <Station key={node.id} node={node} mode={mode} index={index} />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
