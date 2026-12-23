import type { ThemeOptions } from "@mui/material/styles";
import type {} from "@mui/material/Typography";
import type { Locale } from "@/src/i18n";
import { geometry, typefaces, typographyScale } from "./tokens";

declare module "@mui/material/styles" {
  interface TypographyVariants {
    display: TypographyVariants["h1"];
    bodyLarge: TypographyVariants["body1"];
    assessment: TypographyVariants["body1"];
    numeric: TypographyVariants["body1"];
  }
  interface TypographyVariantsOptions {
    display?: TypographyVariants["display"];
    bodyLarge?: TypographyVariants["bodyLarge"];
    assessment?: TypographyVariants["assessment"];
    numeric?: TypographyVariants["numeric"];
  }
}

declare module "@mui/material/Typography" {
  interface TypographyPropsVariantOverrides {
    display: true;
    bodyLarge: true;
    assessment: true;
    numeric: true;
  }
}

export const mobile = `@media (width < ${geometry.tabletWidth}px)`;
export const reducedMotion = "@media (prefers-reduced-motion: reduce)";

export function createTypography(locale: Locale): ThemeOptions["typography"] {
  const fonts = typefaces[locale];
  const bodyLineHeight = locale === "fa" ? 1.9 : 1.6;

  function variant(
    role: keyof typeof typographyScale,
    fontFamily = fonts.body as string,
    lineHeight = bodyLineHeight,
  ) {
    const [desktop, small, fontWeight] = typographyScale[role];
    return {
      fontFamily,
      fontSize: `${desktop / 16}rem`,
      fontWeight,
      lineHeight,
      letterSpacing: "normal",
      [mobile]: { fontSize: `${small / 16}rem` },
    };
  }

  const heading = (role: "display" | "h1" | "h2" | "h3" | "h4") =>
    variant(role, fonts.heading, locale === "fa" ? 1.45 : 1.25);

  return {
    fontFamily: fonts.body,
    display: heading("display"),
    h1: heading("h1"),
    h2: heading("h2"),
    h3: heading("h3"),
    h4: heading("h4"),
    h5: heading("h4"),
    h6: heading("h4"),
    subtitle1: variant("subtitle1"),
    subtitle2: variant("subtitle1"),
    bodyLarge: variant("bodyLarge"),
    body1: variant("body1"),
    body2: variant("body2"),
    button: { ...variant("button"), textTransform: "none" },
    caption: variant("caption"),
    assessment: variant("assessment", typefaces.assessment, 1.65),
    numeric: { ...variant("body1"), fontVariantNumeric: "tabular-nums" },
  };
}
