import { alpha, createTheme, lighten, type ThemeOptions } from "@mui/material/styles";
import { directionOf, translate, type Locale } from "@/src/i18n";
import { createComponentOverrides } from "./overrides";
import { coolPrimaryInteraction, geometry, interaction, motion, resolveScheme, statusNames, type AppearanceMode, type PaletteVariant } from "./tokens";
import { createTypography } from "./typography";

export function createBandoraTheme(
  mode: AppearanceMode,
  locale: Locale,
  portalContainer?: () => HTMLElement,
  variant: PaletteVariant = "foundation",
) {
  const colors = resolveScheme(mode, variant);
  const direction = directionOf(locale);
  const shadowColor = mode === "dark" ? "#000000" : colors.text;
  const shadows: NonNullable<ThemeOptions["shadows"]> = [
    "none",
    `0 1px 3px ${alpha(shadowColor, mode === "dark" ? 0.24 : 0.08)}`,
    `0 2px 6px ${alpha(shadowColor, mode === "dark" ? 0.32 : 0.10)}`,
    `0 4px 12px ${alpha(shadowColor, mode === "dark" ? 0.40 : 0.12)}`,
    "none", "none", "none", "none", "none", "none", "none", "none", "none", "none",
    "none", "none", "none", "none", "none", "none", "none", "none", "none", "none", "none",
  ];
  const onStatus = mode === "light" ? colors.surface : colors.background;
  const statusPalette = Object.fromEntries(statusNames.map((name) => [
    name, { main: colors.status[name].foreground, contrastText: onStatus },
  ]));

  return createTheme({
    direction,
    modularCssLayers: "@layer theme, base, mui, components, utilities;",
    spacing: geometry.spacing,
    shape: { borderRadius: geometry.radius.control },
    shadows,
    motion: { reducedMotion: "system" },
    transitions: {
      easing: { easeInOut: motion.easing, easeOut: motion.easing, easeIn: motion.easing, sharp: motion.easing },
      duration: {
        shortest: motion.press,
        shorter: motion.hover,
        short: motion.choice,
        standard: motion.theme,
        enteringScreen: motion.dialogOpen,
        leavingScreen: motion.dialogClose,
      },
    },
    palette: {
      mode,
      background: { default: colors.background, paper: colors.surface },
      text: { primary: colors.text, secondary: colors.secondaryText },
      primary: {
        main: colors.primary,
        contrastText: colors.onPrimary,
        dark: mode === "light" ? (variant === "cool" ? coolPrimaryInteraction.hover : interaction.lightPrimaryHover) : lighten(colors.primary, interaction.darkPrimaryHoverMix),
      },
      secondary: { main: colors.secondary, contrastText: colors.onSecondary },
      action: {
        hoverOpacity: interaction.hoverOpacity,
        selected: mode === "light" && variant === "cool" ? colors.status.info.container : colors.status.success.container,
        disabled: mode === "light" ? colors.inputOutline : colors.secondaryText,
        disabledBackground: colors.secondarySurface,
      },
      divider: colors.border,
      ...statusPalette,
    },
    typography: createTypography(locale),
    components: createComponentOverrides(mode, translate(locale, "common.close"), direction, portalContainer, variant),
  });
}
