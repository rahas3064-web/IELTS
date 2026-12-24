import type { CSSProperties } from "react";
import { coolLightScheme, coolPrimaryInteraction } from "@/src/design-system/tokens";

const light = coolLightScheme;

export const landingPalette = {
  "--landing-bg": light.background,
  "--landing-paper": light.surface,
  "--landing-secondary": light.secondarySurface,
  "--landing-ink": light.text,
  "--landing-muted": light.secondaryText,
  "--landing-primary": light.primary,
  "--landing-on-primary": light.onPrimary,
  "--landing-hover": coolPrimaryInteraction.hover,
  "--landing-accent": light.accent,
  "--landing-border": light.border,
  "--landing-focus": light.focus,
  "--landing-outline": light.inputOutline,
  "--landing-error": light.status.error.foreground,
  "--landing-success": light.status.success.foreground,
} as CSSProperties;
