import Link from "@/components/link";
import { Sparkle as Sparkles } from "@/src/design-system/icons/phosphor";
import { useT } from "@/src/i18n";

export function AssistantButton() {
  const { t } = useT();
  return (
    <Link href="/app/assistant" className="bd-iconbtn bd-assistant" aria-label={t("nav.assistant")}>
      <Sparkles size={18} aria-hidden />
    </Link>
  );
}
