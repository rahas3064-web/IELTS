import Link from "@/components/link";
import { useT } from "@/src/i18n";

/** A placeholder for destinations without available curriculum content. */
export function SoonPage({ activity = false }: { activity?: boolean }) {
  const { t } = useT();
  return (
    <section className="bd-card bd-soon">
      <p className="bd-soon__title">{t(activity ? "path.activityUnavailable" : "placeholder.soon")}</p>
      <Link href="/app" className="bd-btn bd-btn--outline">{t("placeholder.back")}</Link>
    </section>
  );
}
