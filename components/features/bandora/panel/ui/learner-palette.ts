import type { CSSProperties } from "react";
import { motion, schemes, resolveScheme } from "@/src/design-system/tokens";

const editorialPalette = {
  "--vr-navy": schemes.light.text,
  "--vr-ivory": schemes.light.background,
  "--vr-paper": schemes.light.surface,
  "--vr-sage": schemes.light.primary,
  "--vr-blue": schemes.light.accent,
  "--vr-mist": schemes.dark.accent,
  "--vr-dark-raised": schemes.dark.secondarySurface,
  "--vr-ease": motion.easing,
  "--vr-choice-motion": motion.choice + "ms",
} as CSSProperties;

export function learnerPalette(mode: keyof typeof schemes): CSSProperties {
  const p = resolveScheme(mode, "cool");
  return {
    ...editorialPalette,
    ...(mode === "light" ? { "--vr-ivory": p.surface, "--vr-paper": p.surface, "--vr-sage": p.primary, "--vr-blue": p.accent } : {}),
    "--vr-bg": p.background, "--vr-surface": p.surface, "--vr-raised": p.secondarySurface,
    "--vr-ink": p.text, "--vr-muted": p.secondaryText, "--vr-border": p.border,
    "--vr-outline": p.inputOutline, "--vr-accent": p.accentText, "--vr-focus": p.focus,
    "--vr-primary": p.primary, "--vr-on-primary": p.onPrimary,
    "--vr-success": p.status.success.foreground, "--vr-success-bg": p.status.success.container,
    "--vr-error": p.status.error.foreground, "--vr-error-bg": p.status.error.container,

    "--bd-bg": p.background, "--bd-surface": p.surface, "--bd-ink": p.text, "--bd-navy": p.text,
    "--bd-body": p.text, "--bd-muted": p.secondaryText, "--bd-gold": p.focus, "--bd-gold-deep": p.accentText,
    "--bd-border": p.border, "--bd-border-soft": p.border, "--bd-item": p.secondarySurface,
    "--bd-wash": p.secondarySurface, "--bd-select": p.status.info.container, "--bd-navy-hover": p.secondaryText,
    "--bd-outline-hover": p.secondarySurface, "--bd-danger": p.status.error.foreground,
    "--bd-green": p.status.success.foreground, "--bd-green-bg": p.status.success.container,

    "--bd-radius": "14px", "--bd-radius-sm": "9px", "--bd-wrong-bg": p.status.error.container,
    "--bd-wrong-edge": p.status.error.foreground, "--bd-check-fill": p.status.success.container,
    "--bd-pending": p.inputOutline, "--bd-tint": p.secondarySurface, "--bd-bluegray": p.accentText,
    colorScheme: mode,
  } as CSSProperties;
}
