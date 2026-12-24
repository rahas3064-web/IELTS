export type AppearanceMode = "light" | "dark";

export const statusNames = ["success", "warning", "error", "info"] as const;
export type StatusName = (typeof statusNames)[number];

type Status = { foreground: string; container: string };

type BrandScheme = {
  background: string;
  surface: string;
  secondarySurface: string;
  text: string;
  secondaryText: string;
  primary: string;
  onPrimary: string;
  secondary: string;
  onSecondary: string;
  accent: string;
  onAccent: string;
  accentText: string;
  focus: string;
  border: string;
  inputOutline: string;
  status: Record<StatusName, Status>;
};

export const schemes = {
  light: {
    background: "#F4EFE6",
    surface: "#FBF8F3",
    secondarySurface: "#E7DFD2",
    text: "#1A2332",
    secondaryText: "#5C564E",
    primary: "#3F5C4B",
    onPrimary: "#F4EFE6",
    secondary: "#1A2332",
    onSecondary: "#F4EFE6",
    accent: "#758DA6",
    onAccent: "#1A2332",
    accentText: "#526C87",
    focus: "#526C87",
    border: "#B7AA98",
    inputOutline: "#887F71",
    status: {
      success: { foreground: "#166534", container: "#E3EDE2" },
      warning: { foreground: "#92400E", container: "#F5E9D1" },
      error: { foreground: "#B42318", container: "#F4DFDF" },
      info: { foreground: "#526C87", container: "#E8EEF4" },
    },
  },
  dark: {
    background: "#141B26",
    surface: "#1C2533",
    secondarySurface: "#2A3344",
    text: "#F4EFE6",
    secondaryText: "#D4C8B8",
    primary: "#A4BAA0",
    onPrimary: "#141B26",
    secondary: "#F4EFE6",
    onSecondary: "#141B26",
    accent: "#A6BCD3",
    onAccent: "#141B26",
    accentText: "#A6BCD3",
    focus: "#A6BCD3",
    border: "#354153",
    inputOutline: "#8493A5",
    status: {
      success: { foreground: "#9DCFB0", container: "#243B32" },
      warning: { foreground: "#E6C08A", container: "#403527" },
      error: { foreground: "#F0B4AE", container: "#422C32" },
      info: { foreground: "#A6BCD3", container: "#293A4D" },
    },
  },
} as const satisfies Record<AppearanceMode, BrandScheme>;

export const geometry = {
  spacing: 4,
  preferredSpacing: [4, 8, 12, 16, 24, 32, 48, 64],
  radius: { control: 8, card: 12, dialog: 16, pill: 999 },
  controlHeight: 44,
  mobileActionHeight: 48,
  tabletWidth: 768,
  borderWidth: 1,
  dialogPadding: { mobile: 16, desktop: 24 },
  focus: { width: 2, offset: 2 },
} as const;

export const typefaces = {
  en: { heading: '"Playfair Display", "Vazirmatn Persian", Georgia, serif', body: 'Newsreader, "Vazirmatn Persian", Georgia, serif' },
  fa: { heading: 'Estedad, Vazirmatn, sans-serif', body: 'Vazirmatn, sans-serif' },
  assessment: 'Newsreader, "Vazirmatn Persian", Georgia, serif',
} as const;

export const lightSecondaryRoles = {
  accentText: "#49627D",
  inputOutline: "#80776A",
} as const;

export const motion = {
  hover: 120,
  press: 100,
  focus: 0,
  choice: 150,
  menu: 180,
  tooltip: 150,
  dialogOpen: 250,
  dialogClose: 180,
  progress: 400,
  theme: 200,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

export const interaction = {
  lightPrimaryHover: "#344E3F",
  lightPrimaryPressed: "#2B4235",
  darkPrimaryHoverMix: 0.08,
  darkPrimaryPressedMix: 0.16,
  hoverOpacity: 0.06,
  pressedOpacity: 0.12,
  backdrop: { light: 0.32, dark: 0.56 },
} as const;

export const typographyScale = {
  display: [48, 36, 600],
  h1: [32, 28, 600],
  h2: [26, 24, 600],
  h3: [22, 20, 600],
  h4: [18, 18, 500],
  subtitle1: [16, 16, 500],
  bodyLarge: [18, 18, 400],
  body1: [16, 16, 400],
  body2: [14, 14, 400],
  button: [14, 14, 600],
  caption: [12, 12, 400],
  assessment: [18, 16, 400],
} as const;

// Official Bandora light palette, approved by Raha 2026-12-23 for the landing and learner experience. Previous foundation retained for compatibility; dark tokens unchanged.
export type PaletteVariant = "foundation" | "cool";
export const coolLightScheme = {
  ...schemes.light,
  background: "#F2F5F8",
  surface: "#FFFFFF",
  secondarySurface: "#E8EDF3",
  text: "#1A2332",
  secondaryText: "#4D5C6E",
  primary: "#49627D",
  onPrimary: "#FFFFFF",
  secondary: "#1A2332",
  onSecondary: "#FFFFFF",
  accent: "#A6BCD3",
  onAccent: "#1A2332",
  accentText: "#405872",
  focus: "#49627D",
  border: "#CCD5DF",
  inputOutline: "#718096",
  status: {
    ...schemes.light.status,
    info: { foreground: "#405872", container: "#E5EDF6" },
  },
} as const satisfies BrandScheme;

export function resolveScheme(mode: AppearanceMode, variant: PaletteVariant = "foundation"): BrandScheme {
  return mode === "light" && variant === "cool" ? coolLightScheme : schemes[mode];
}

export const coolPrimaryInteraction = { hover: "#3D536C", pressed: "#30445C" } as const;
