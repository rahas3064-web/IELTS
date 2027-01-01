import { ArrowCounterClockwise, ArrowLeft, Bell, BookOpen, CalendarBlank, ChartLineUp, ChatText, Check, Crown, DotsThree, Fire, Flag, Gear, Headphones, House, List, Lock, Microphone, PencilSimpleLine, Play, SignOut, Sparkle, TextAlignLeft, Timer, Trophy, User, WarningCircle, X } from "@/src/design-system/icons/phosphor";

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

const ART = {
  "nav-home": House,
  "nav-assistant": Sparkle,
  "nav-practice": PencilSimpleLine,
  "skill-listening": Headphones,
  "skill-reading": BookOpen,
  "skill-writing": PencilSimpleLine,
  "skill-speaking": Microphone,
  "node-lesson": BookOpen,
  "node-practice": PencilSimpleLine,
  "node-challenge": Trophy,
  "node-review": ArrowCounterClockwise,
  "node-checkpoint": Flag,
  "streak-flame": Fire,
  "daily-goal": Flag,
  "lock": Lock,
  "premium-crown": Crown,
  "check": Check,
  "close": X,
  "mic": Microphone,
  "play-once": Play,
  "timer": Timer,
  "word-count": TextAlignLeft,
  "ai-estimate": Sparkle,
  "plan-calendar": CalendarBlank,
  "settings": Gear,
  "back-rtl": ArrowLeft,
  "logout": SignOut,
  "notifications": Bell,
  "person": User,
  "error": WarningCircle,
  "more": DotsThree,
  "list": List,
  "nav-progress": ChartLineUp,
  "nav-feedback": ChatText,
} satisfies Record<BdIconName, typeof House>;

const duotoneIcons = new Set<BdIconName>([
  "skill-listening", "skill-reading", "skill-writing", "skill-speaking",
  "node-challenge", "node-checkpoint", "streak-flame", "daily-goal", "premium-crown",
]);

export function bdIconSize(_name: BdIconName): number {
  return 24;
}

export function BdIcon({ name, size = bdIconSize(name), active }: { name: BdIconName; size?: number; active?: boolean }) {
  const Icon = ART[name];
  const weight = (active ?? duotoneIcons.has(name)) ? "duotone" : "regular";
  return (
    <span data-bd-icon={name} data-icon-weight={weight} style={{ display: "inline-flex", width: size, height: size, lineHeight: 0 }}>
      <Icon size={size} weight={weight} />
    </span>
  );
}
