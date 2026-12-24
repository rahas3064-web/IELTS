import { useId } from "react";
import Link from "@/components/link";
import { useAuth } from "@/src/auth/auth-provider";
import { BdIcon } from "@/components/features/bandora/panel/icons/bd-icon";
import { useT } from "@/src/i18n";
import { LocaleSwitch } from "@/components/features/bandora/panel/shell/locale-switch";
import { usePopover } from "@/components/features/bandora/panel/shell/use-popover";
import { displayName } from "@/server/auth/full-name.js";

export function AvatarMenu({ silhouette = false }: { silhouette?: boolean }) {
  const { t } = useT();
  const { me } = useAuth();
  const popover = usePopover();
  const panelId = useId();
  const name = me ? displayName(me.user.firstName, me.user.lastName) : "";
  const initial = me?.user.firstName.slice(0, 1) ?? "";

  return (
    <div className="bd-pop-wrap" ref={popover.wrap}>
      <button
        type="button"
        className="bd-iconbtn bd-avatar"
        data-popover-trigger
        aria-label={t("account.menu")}
        aria-expanded={popover.open}
        aria-controls={popover.open ? panelId : undefined}
        onClick={popover.toggle}
      >
        {silhouette ? <svg viewBox="0 0 24 24" width="25" height="25" fill="currentColor" aria-hidden="true" data-avatar-silhouette>
          <circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2Z" />
        </svg> : initial || <BdIcon name="person" size={24} />}
      </button>
      {popover.open ? (
        <div className="bd-pop bd-pop--narrow" id={panelId} role="region" aria-label={t("account.menu")}>
          <p className="bd-pop__name">{name}</p>
          <Link href="/app/profile" className="bd-menuitem" onClick={popover.close}>{t("nav.profile")}</Link>
          <div className="bd-pop__lang">
            <span className="bd-hint">{t("locale.label")}</span>
            <LocaleSwitch />
          </div>
        </div>
      ) : null}
    </div>
  );
}
