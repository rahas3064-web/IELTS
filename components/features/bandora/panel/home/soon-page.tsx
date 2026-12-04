import Link from "@/components/link";
import { useT } from "@/src/i18n";

/** Grammar and lesson content are not written yet. */
export function SoonPage() {
  const { t } = useT();
  return (
    <section className="bd-card bd-soon">
      <p className="bd-soon__title">{t("placeholder.soon")}</p>
      <Link href="/app" className="bd-btn bd-btn--outline">{t("placeholder.back")}</Link>
    </section>
  );
}
