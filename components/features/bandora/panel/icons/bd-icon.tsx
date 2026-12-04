import type { CSSProperties } from "react";
import home from "@material-symbols/svg-400/outlined/home.svg?raw";
import smartToy from "@material-symbols/svg-400/outlined/smart_toy.svg?raw";
import edit from "@material-symbols/svg-400/outlined/edit.svg?raw";
import headphones from "@material-symbols/svg-400/outlined/headphones.svg?raw";
import menuBook from "@material-symbols/svg-400/outlined/menu_book.svg?raw";
import recordVoice from "@material-symbols/svg-400/outlined/record_voice_over.svg?raw";
import trophy from "@material-symbols/svg-400/outlined/trophy.svg?raw";
import replay from "@material-symbols/svg-400/outlined/replay.svg?raw";
import flag from "@material-symbols/svg-400/outlined/flag.svg?raw";
import fire from "@material-symbols/svg-400/outlined/local_fire_department.svg?raw";
import lock from "@material-symbols/svg-400/outlined/lock.svg?raw";
import crown from "@material-symbols/svg-400/outlined/crown.svg?raw";
import check from "@material-symbols/svg-400/outlined/check.svg?raw";
import close from "@material-symbols/svg-400/outlined/close.svg?raw";
import mic from "@material-symbols/svg-400/outlined/mic.svg?raw";
import play from "@material-symbols/svg-400/outlined/play_arrow.svg?raw";
import timer from "@material-symbols/svg-400/outlined/timer.svg?raw";
import notes from "@material-symbols/svg-400/outlined/notes.svg?raw";
import stars from "@material-symbols/svg-400/outlined/stars.svg?raw";
import calendar from "@material-symbols/svg-400/outlined/calendar_month.svg?raw";
import settings from "@material-symbols/svg-400/outlined/settings.svg?raw";
import arrowBack from "@material-symbols/svg-400/outlined/arrow_back.svg?raw";
import quiz from "@material-symbols/svg-400/outlined/quiz.svg?raw";
import monitoring from "@material-symbols/svg-400/outlined/monitoring.svg?raw";
import rateReview from "@material-symbols/svg-400/outlined/rate_review.svg?raw";
import logout from "@material-symbols/svg-400/outlined/logout.svg?raw";
import notifications from "@material-symbols/svg-400/outlined/notifications.svg?raw";
import person from "@material-symbols/svg-400/outlined/person.svg?raw";
import error from "@material-symbols/svg-400/outlined/error.svg?raw";
import moreHoriz from "@material-symbols/svg-400/outlined/more_horiz.svg?raw";
import list from "@material-symbols/svg-400/outlined/list.svg?raw";

/** Names passed to `BdIcon`. Artwork is Material Symbols outlined. */
export const BD_ICON_NAMES = [
  "nav-home",
  "nav-assistant",
  "nav-practice",
  "skill-listening",
  "skill-reading",
  "skill-writing",
  "skill-speaking",
  "node-lesson",
  "node-practice",
  "node-challenge",
  "node-review",
  "node-checkpoint",
  "streak-flame",
  "daily-goal",
  "lock",
  "premium-crown",
  "check",
  "close",
  "mic",
  "play-once",
  "timer",
  "word-count",
  "ai-estimate",
  "plan-calendar",
  "settings",
  "back-rtl",
  "logout",
  "notifications",
  "person",
  "error",
  "more",
  "list",
  "nav-progress",
  "nav-feedback",
] as const;

export type BdIconName = (typeof BD_ICON_NAMES)[number];

const ART: Record<BdIconName, string> = {
  "nav-home": home,
  "nav-assistant": smartToy,
  "nav-practice": edit,
  "skill-listening": headphones,
  "skill-reading": menuBook,
  "skill-writing": edit,
  "skill-speaking": recordVoice,
  "node-lesson": menuBook,
  "node-practice": edit,
  "node-challenge": trophy,
  "node-review": replay,
  "node-checkpoint": flag,
  "streak-flame": fire,
  "daily-goal": flag,
  "lock": lock,
  "premium-crown": crown,
  "check": check,
  "close": close,
  "mic": mic,
  "play-once": play,
  "timer": timer,
  "word-count": notes,
  "ai-estimate": stars,
  "plan-calendar": calendar,
  "settings": settings,
  "back-rtl": arrowBack,
  "logout": logout,
  "notifications": notifications,
  "person": person,
  "error": error,
  "more": moreHoriz,
  "list": list,
  "nav-progress": monitoring,
  "nav-feedback": rateReview,
};

/** Material Symbols are 24px. Close stays 24 so the hit target is the button, not the glyph. */
export function bdIconSize(_name: BdIconName): number {
  return 24;
}

export function BdIcon({
  name,
  size,
}: {
  name: BdIconName;
  /** Kept so older call sites compile. Colour now comes from the parent, not a second drawing. */
  active?: boolean;
  size?: number;
}) {
  const px = size ?? bdIconSize(name);
  const html = ART[name]
    .replace(/\bwidth="48"/, `width="${px}"`)
    .replace(/\bheight="48"/, `height="${px}"`)
    .replace("<svg ", '<svg fill="currentColor" aria-hidden="true" focusable="false" ');
  const style: CSSProperties = { display: "inline-flex", width: px, height: px, lineHeight: 0 };
  return <span data-bd-icon={name} style={style} dangerouslySetInnerHTML={{ __html: html }} />;
}
