import { alpha, lighten, type ThemeOptions } from "@mui/material/styles";
import { CaretDown as ChevronDown, WarningCircle as CircleAlert, CheckCircle as CircleCheck, Info, Warning as TriangleAlert, X } from "@/src/design-system/icons/phosphor";
import { coolPrimaryInteraction, geometry, interaction, lightSecondaryRoles, motion, resolveScheme, statusNames, type AppearanceMode, type PaletteVariant } from "./tokens";
import { mobile, reducedMotion } from "./typography";

function AlertCloseIcon({ className }: { className?: string }) {
  return <X className={className} size={20} aria-hidden="true" />;
}

export function createComponentOverrides(
  mode: AppearanceMode,
  closeLabel: string,
  direction: "ltr" | "rtl",
  container?: () => HTMLElement,
  variant: PaletteVariant = "foundation",
): NonNullable<ThemeOptions["components"]> {
  const c = resolveScheme(mode, variant);
  const cool = mode === "light" && variant === "cool";
  const secondaryRoles = cool ? { accentText: c.accentText, inputOutline: c.inputOutline } : lightSecondaryRoles;
  const { control, card, dialog, pill } = geometry.radius;
  const stroke = geometry.borderWidth;
  const target = geometry.controlHeight;
  const outline = `${geometry.focus.width}px solid ${c.focus}`;
  const focusRing = { outline, outlineOffset: geometry.focus.offset };
  const hoverFill = alpha(c.text, interaction.hoverOpacity);
  const pressedFill = alpha(c.text, interaction.pressedOpacity);
  const primaryHover = mode === "light"
    ? (cool ? coolPrimaryInteraction.hover : interaction.lightPrimaryHover)
    : lighten(c.primary, interaction.darkPrimaryHoverMix);
  const primaryPress = mode === "light"
    ? (cool ? coolPrimaryInteraction.pressed : interaction.lightPrimaryPressed)
    : lighten(c.primary, interaction.darkPrimaryPressedMix);
  const transition = (properties: string[], duration: number) =>
    properties.map((property) => `${property} ${duration}ms ${motion.easing}`).join(", ");
  const controlMotion = {
    transition: transition(["background-color", "color", "border-color"], motion.hover),
    "&:active": { transitionDuration: `${motion.press}ms` },
    [reducedMotion]: { transition: "none", "&:active": { transition: "none" } },
  };
  const pointerStates = {
    "@media (hover: hover)": { "&:hover:not(.Mui-disabled)": { backgroundColor: hoverFill } },
    "&:active:not(.Mui-disabled)": { ...controlMotion["&:active"], backgroundColor: pressedFill, transform: "none" },
  };
  const selected = {
    color: c.text,
    backgroundColor: cool ? c.status.info.container : c.status.success.container,
    boxShadow: `inset 0 0 0 ${stroke}px ${c.primary}`,
  };
  const selectableRow = {
    ...controlMotion,
    ...pointerStates,
    minHeight: target,
    borderRadius: control,
    borderInlineStart: `${geometry.focus.width}px solid transparent`,
    "&.Mui-selected, &.Mui-selected:hover": { ...selected, borderInlineStartColor: c.primary },
  };
  const choice = {
    minHeight: target,
    minWidth: target,
    color: c.inputOutline,
    "@media (hover: hover)": { "&:hover": { backgroundColor: hoverFill } },
    "&.Mui-checked, &.MuiCheckbox-indeterminate": { color: c.primary },
    "&.Mui-disabled": { color: mode === "light" ? c.inputOutline : c.secondaryText },
    transition: transition(["color", "background-color"], motion.choice),
    [reducedMotion]: { transition: "none" },
  };
  const dialogPadding = "var(--bandora-dialog-padding)";
  const start = direction === "rtl" ? "right" : "left";
  const statusIcons = (
    <span aria-hidden="true">
      <CircleCheck data-bandora-status-icon="success" size={22} />
      <TriangleAlert data-bandora-status-icon="warning" size={22} />
      <CircleAlert data-bandora-status-icon="error" size={22} />
      <Info data-bandora-status-icon="info" size={22} />
    </span>
  );

  return {
    MuiTypography: {
      defaultProps: { variantMapping: { display: "p", bodyLarge: "p", assessment: "p", numeric: "span" } },
      styleOverrides: {
        root: {
          '&[data-bandora-accent="text"]': { color: c.accentText },
          '&[data-bandora-accent="text"][data-bandora-surface="accent"]': { color: c.onAccent },
          ...(mode === "light" && {
            '&[data-bandora-accent="text"][data-bandora-surface="secondary"]': { color: secondaryRoles.accentText },
          }),
        },
      },
    },
    MuiLink: {
      defaultProps: { underline: "always" },
      styleOverrides: {
        root: {
          ...controlMotion,
          color: c.accentText,
          textUnderlineOffset: "0.15em",
          "&:hover": { textDecorationThickness: "2px" },
          "&:focus-visible": focusRing,
          ...(mode === "light" && {
            '&[data-bandora-surface="secondary"]': { color: secondaryRoles.accentText },
          }),
          '&[data-bandora-surface="accent"]': {
            color: c.onAccent,
            "&:focus-visible": { ...focusRing, outlineColor: c.onAccent },
          },
        },
      },
    },
    MuiButtonBase: {
      defaultProps: { disableRipple: true },
      styleOverrides: { root: { "&.Mui-focusVisible, &:focus-visible": focusRing } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          ...controlMotion,
          minHeight: target,
          borderRadius: control,
          "&:active": { ...controlMotion["&:active"], transform: "none" },
          "&.MuiButton-outlined": { borderColor: "currentColor" },
          "&.MuiButton-outlined:not(.Mui-disabled), &.MuiButton-text:not(.Mui-disabled)": {
            "@media (hover: hover)": { "&:hover": { backgroundColor: hoverFill } },
            "&:active": { backgroundColor: pressedFill },
          },
          "&.MuiButton-contained.MuiButton-colorPrimary": {
            color: c.onPrimary,
            backgroundColor: c.primary,
            "@media (hover: hover)": { "&:hover:not(.Mui-disabled)": { backgroundColor: primaryHover } },
            "&:active:not(.Mui-disabled)": { backgroundColor: primaryPress },
            [mobile]: {
              '&.MuiButton-fullWidth, &[data-bandora-action="primary"]': { minHeight: geometry.mobileActionHeight },
            },
          },
          '&[aria-pressed="true"]:not(.Mui-disabled)': {
            ...selected,
            textDecoration: "underline",
            textDecorationThickness: "2px",
            textUnderlineOffset: "0.15em",
          },
          "&.Mui-disabled:not(.MuiButton-loading)": {
            color: mode === "light" ? c.inputOutline : c.secondaryText,
            "&.MuiButton-contained": { backgroundColor: c.secondarySurface },
          },
          "&.MuiButton-loading .MuiButton-loadingIndicator": { color: c.text },
          "&.MuiButton-loading.MuiButton-loadingPositionCenter": { color: "transparent" },
          "&.MuiButton-loading.MuiButton-contained.MuiButton-colorPrimary .MuiButton-loadingIndicator": { color: c.onPrimary },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          ...controlMotion,
          ...pointerStates,
          minWidth: target,
          minHeight: target,
          borderRadius: control,
          '&[aria-pressed="true"]:not(.Mui-disabled)': selected,
        },
      },
    },
    MuiTextField: {
      defaultProps: { variant: "outlined" },
      styleOverrides: {
        root: mode === "light"
          ? { '&[data-bandora-surface="secondary"] > .MuiOutlinedInput-root': { "--bandora-rest-outline": secondaryRoles.inputOutline } }
          : {},
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          ...controlMotion,
          "--bandora-rest-outline": c.inputOutline,
          minHeight: target,
          borderRadius: control,
          ...(mode === "light" && {
            '&[data-bandora-surface="secondary"]': { "--bandora-rest-outline": secondaryRoles.inputOutline },
          }),
          "&:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline": { borderColor: "var(--bandora-rest-outline)" },
          "@media (hover: hover)": {
            "&:hover:not(.Mui-disabled):not(.Mui-focused):not(.Mui-error):not(.Mui-readOnly) .MuiOutlinedInput-notchedOutline": {
              borderColor: c.text,
            },
          },
          "&.Mui-focused:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline": { borderColor: c.focus, borderWidth: geometry.focus.width },
          "&.Mui-error:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline": { borderColor: c.status.error.foreground },
          "&.Mui-error.Mui-focused:not(.Mui-disabled)": focusRing,
          "&.Mui-disabled .MuiOutlinedInput-notchedOutline": { borderColor: c.border },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          color: c.secondaryText,
          "&.Mui-focused": { color: c.focus },
          "&.Mui-error": { color: c.status.error.foreground },
          "&.Mui-disabled": { color: c.secondaryText },
          [reducedMotion]: { transition: "none" },
        },
      },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { color: c.secondaryText, "&.Mui-error": { color: c.status.error.foreground } } },
    },
    MuiSelect: {
      defaultProps: { variant: "outlined", IconComponent: ChevronDown },
      styleOverrides: { icon: { color: c.secondaryText, width: 20, height: 20 } },
    },
    MuiCheckbox: { styleOverrides: { root: choice } },
    MuiRadio: { styleOverrides: { root: choice } },
    MuiRadioGroup: { styleOverrides: { root: { gap: geometry.spacing } } },
    MuiSwitch: {
      styleOverrides: {
        root: { minHeight: target },
        track: { backgroundColor: c.inputOutline, opacity: 1, [reducedMotion]: { transition: "none" } },
        switchBase: {
          color: c.surface,
          transition: transition(["transform", "color"], motion.choice),
          "&.Mui-checked": { color: c.onPrimary },
          "&.Mui-checked + .MuiSwitch-track": { backgroundColor: c.primary, opacity: 1 },
          "&.Mui-disabled + .MuiSwitch-track": { opacity: 0.38 },
          [reducedMotion]: { transition: "none" },
        },
      },
    },
    MuiFormControlLabel: { styleOverrides: { root: { minHeight: target }, label: { color: c.text, "&.Mui-disabled": { color: c.secondaryText } } } },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backgroundColor: c.surface,
          backgroundImage: "none",
          transition: transition(["background-color", "color"], motion.theme),
          [reducedMotion]: { transition: "none" },
          '&[data-bandora-surface="secondary"]': { backgroundColor: c.secondarySurface, color: c.text },
          '&[data-bandora-surface="accent"]': { backgroundColor: c.accent, color: c.onAccent },
        },
        outlined: { border: `${stroke}px solid ${c.border}` },
      },
    },
    MuiCard: {
      defaultProps: { variant: "outlined" },
      styleOverrides: { root: { borderRadius: card } },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          ...controlMotion,
          borderRadius: pill,
          "&.MuiChip-clickable": { minHeight: target },
          '&[aria-pressed="true"]:not(.Mui-disabled)': { ...selected, textDecoration: "underline" },
        },
      },
    },
    MuiBadge: {
      styleOverrides: { badge: { borderRadius: pill, fontVariantNumeric: "tabular-nums" } },
    },
    MuiAlert: {
      defaultProps: {
        role: "status",
        closeText: closeLabel,
        slots: { closeIcon: AlertCloseIcon },
        iconMapping: Object.fromEntries(statusNames.map((name) => [name, statusIcons])),
      },
      styleOverrides: {
        icon: { color: "inherit", opacity: 1, "& [data-bandora-status-icon]": { display: "none" } },
        action: {
          "& .MuiButtonBase-root": { color: "inherit" },
          "& .MuiButtonBase-root.Mui-focusVisible, & .MuiButtonBase-root:focus-visible": { ...focusRing, outlineColor: "currentColor" },
        },
        root: {
          variants: statusNames.flatMap((name) => {
            const status = c.status[name];
            return (["standard", "outlined", "filled"] as const).map((variant) => ({
              props: (props: { color?: string; severity?: string; variant?: string; ownerState?: { color?: string; severity?: string; variant?: string } }) => {
                const state = props.ownerState ?? props;
                return (state.color ?? state.severity ?? "success") === name && (state.variant ?? "standard") === variant;
              },
              style: {
                color: variant === "filled" ? (mode === "light" ? c.surface : c.background) : status.foreground,
                backgroundColor: variant === "filled" ? status.foreground : status.container,
                ...(variant === "outlined" && { border: `${stroke}px solid ${status.foreground}` }),
                [`& .MuiAlert-icon [data-bandora-status-icon="${name}"]`]: { display: "block" },
              },
            }));
          }),
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: {
          backgroundColor: c.secondarySurface,
          borderRadius: pill,
          [reducedMotion]: { "& .MuiLinearProgress-bar, & .MuiLinearProgress-dashed": { animation: "none", transition: "none" } },
        },
        bar: { transitionDuration: `${motion.progress}ms` },
      },
    },
    MuiCircularProgress: {
      styleOverrides: {
        root: {
          [reducedMotion]: {
            animation: "none",
            "& .MuiCircularProgress-circle": { animation: "none", transition: "none" },
          },
        },
        circle: { transitionDuration: `${motion.progress}ms` },
      },
    },
    MuiSkeleton: {
      styleOverrides: { root: { backgroundColor: c.secondarySurface, [reducedMotion]: { animation: "none", "&::after": { animation: "none", display: "none" } } } },
    },
    MuiDialog: {
      defaultProps: {
        container,
        transitionDuration: { enter: motion.dialogOpen, exit: motion.dialogClose },
        slotProps: { paper: { elevation: 3 } },
      },
      styleOverrides: {
        paper: {
          borderRadius: dialog,
          backgroundImage: "none",
          "--bandora-dialog-padding": String(geometry.dialogPadding.desktop) + "px",
          [mobile]: { "--bandora-dialog-padding": String(geometry.dialogPadding.mobile) + "px" },
        },
      },
    },
    MuiDialogTitle: { styleOverrides: { root: { padding: dialogPadding, paddingBottom: 0 } } },
    MuiDialogContent: { styleOverrides: { root: { padding: dialogPadding, ".MuiDialogTitle-root + &": { paddingTop: geometry.spacing * 3 } } } },
    MuiDialogActions: { styleOverrides: { root: { padding: dialogPadding, paddingTop: 0, gap: geometry.spacing * 2 } } },
    MuiModal: {
      defaultProps: { container },
      styleOverrides: {
        root: ({ ownerState }) => ({
          "--bandora-lock-document-scroll":
            !ownerState.disableScrollLock && (ownerState.open || (ownerState.closeAfterTransition && !ownerState.exited)) ? "1" : "0",
        }),
      },
    },
    MuiBackdrop: {
      styleOverrides: {
        root: { backgroundColor: alpha("#000000", interaction.backdrop[mode]), "&.MuiBackdrop-invisible": { backgroundColor: "transparent" } },
      },
    },
    MuiDrawer: {
      defaultProps: { elevation: 3, transitionDuration: { enter: motion.dialogOpen, exit: motion.dialogClose } },
      styleOverrides: { paper: { backgroundImage: "none" } },
    },
    MuiMenu: {
      defaultProps: {
        transitionDuration: motion.menu, elevation: 2,
        anchorOrigin: { vertical: "bottom", horizontal: start },
        transformOrigin: { vertical: "top", horizontal: start },
      },
      styleOverrides: { paper: { borderRadius: control }, list: { padding: geometry.spacing } },
    },
    MuiMenuItem: { styleOverrides: { root: selectableRow } },
    MuiPopover: {
      defaultProps: {
        container, transitionDuration: motion.menu, elevation: 2,
        anchorOrigin: { vertical: "top", horizontal: start },
        transformOrigin: { vertical: "top", horizontal: start },
      },
      styleOverrides: { paper: { borderRadius: card, backgroundImage: "none" } },
    },
    MuiPopper: { defaultProps: { container } },
    MuiTooltip: {
      defaultProps: { slotProps: { transition: { timeout: motion.tooltip } } },
      styleOverrides: { tooltip: { color: c.onSecondary, backgroundColor: c.secondary, borderRadius: control }, arrow: { color: c.secondary } },
    },
    MuiTabs: {
      styleOverrides: {
        root: { minHeight: target },
        indicator: { backgroundColor: c.primary, height: geometry.focus.width, [reducedMotion]: { transition: "none" } },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          ...controlMotion,
          ...pointerStates,
          minHeight: target,
          textTransform: "none",
          "&.Mui-selected": { color: c.primary, textDecoration: "underline", textUnderlineOffset: "0.15em" },
        },
      },
    },
    MuiListItemButton: { styleOverrides: { root: selectableRow } },
  };
}
