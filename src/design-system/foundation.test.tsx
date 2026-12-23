// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Dialog from "@mui/material/Dialog";
import { getContrastRatio, useTheme as useMuiTheme } from "@mui/material/styles";
import { ThemeProvider, useTheme } from "next-themes";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/src/i18n";
import { BandoraThemeProvider } from "./provider";
import { createBandoraTheme } from "./theme";
import { geometry, interaction, lightSecondaryRoles, motion, schemes, typefaces } from "./tokens";

describe("Bandora theme", () => {
  it.each(["light", "dark"] as const)("resolves the %s scheme and geometry", (mode) => {
    const theme = createBandoraTheme(mode, "en");
    expect(theme.palette.mode).toBe(mode);
    expect(theme.palette.background).toMatchObject({
      default: schemes[mode].background,
      paper: schemes[mode].surface,
    });
    expect(theme.palette.primary).toMatchObject({
      main: schemes[mode].primary,
      contrastText: schemes[mode].onPrimary,
    });
    expect(theme.spacing(3)).toBe("12px");
    expect(theme.shape.borderRadius).toBe(geometry.radius.control);
    expect(new Set(theme.shadows).size).toBe(4);
    expect(theme.shadows[3]).toContain(mode === "dark" ? "rgba(0, 0, 0, 0.4)" : "rgba(26, 35, 50, 0.12)");
    expect(theme.components?.MuiMenu?.defaultProps?.elevation).toBe(2);
    expect(theme.components?.MuiPopover?.defaultProps?.elevation).toBe(2);
    expect(theme.components?.MuiDrawer?.defaultProps?.elevation).toBe(3);
    expect(theme.motion.reducedMotion).toBe("system");
    expect(theme.components?.MuiDialog?.defaultProps?.transitionDuration)
      .toEqual({ enter: motion.dialogOpen, exit: motion.dialogClose });
    expect(theme.components?.MuiButtonBase?.defaultProps?.disableRipple).toBe(true);
    expect(theme.components?.MuiButtonBase?.styleOverrides?.root).toMatchObject({
      "&.Mui-focusVisible, &:focus-visible": { outline: "2px solid " + schemes[mode].focus, outlineOffset: 2 },
    });
  });

  it.each(["light", "dark"] as const)("meets contrast thresholds for %s semantic roles", (mode) => {
    const c = schemes[mode];
    const theme = createBandoraTheme(mode, "en");
    for (const surface of [c.background, c.surface, c.secondarySurface]) {
      for (const foreground of [c.text, c.secondaryText]) {
        expect(getContrastRatio(foreground, surface)).toBeGreaterThanOrEqual(4.5);
      }
      expect(getContrastRatio(c.focus, surface)).toBeGreaterThanOrEqual(3);
    }

    for (const surface of [c.background, c.surface]) {
      expect(getContrastRatio(c.accentText, surface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(c.inputOutline, surface)).toBeGreaterThanOrEqual(3);
    }
    if (mode === "light") {
      // Preserve approved values and explicitly prohibit these secondary-surface pairings.
      expect(getContrastRatio(c.accentText, c.secondarySurface)).toBeLessThan(4.5);
      expect(getContrastRatio(c.inputOutline, c.secondarySurface)).toBeLessThan(3);
      expect(getContrastRatio(lightSecondaryRoles.accentText, c.secondarySurface)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(lightSecondaryRoles.inputOutline, c.secondarySurface)).toBeGreaterThanOrEqual(3);
      expect(getContrastRatio(c.onPrimary, interaction.lightPrimaryHover)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(c.onPrimary, interaction.lightPrimaryPressed)).toBeGreaterThanOrEqual(4.5);
    }
    for (const [foreground, background] of [
      [c.onPrimary, c.primary], [c.onSecondary, c.secondary], [c.onAccent, c.accent],
    ]) {
      expect(getContrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
    for (const name of ["success", "warning", "error", "info"] as const) {
      const status = c.status[name];
      expect(getContrastRatio(status.foreground, status.container), name).toBeGreaterThanOrEqual(4.5);
      expect(theme.palette[name].main).toBe(status.foreground);
      for (const surface of [c.background, c.surface, c.secondarySurface]) {
        expect(getContrastRatio(status.foreground, surface), name).toBeGreaterThanOrEqual(3);
      }
      const palette = theme.palette[name];
      expect(getContrastRatio(palette.contrastText, palette.main), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each([["fa", "rtl"], ["en", "ltr"]] as const)("uses %s typefaces and %s direction", (locale, dir) => {
    const theme = createBandoraTheme("light", locale);
    expect(theme.direction).toBe(dir);
    expect(theme.typography.fontFamily).toBe(typefaces[locale].body);
    expect(theme.typography.h1.fontFamily).toBe(typefaces[locale].heading);
    expect(theme.typography.display).toMatchObject({ fontSize: "3rem", fontWeight: 600 });
    expect(theme.typography.h1).toMatchObject({ fontSize: "2rem", "@media (width < 768px)": { fontSize: "1.75rem" } });
    expect(theme.typography.body1.lineHeight).toBe(locale === "fa" ? 1.9 : 1.6);
    expect(theme.typography.assessment).toMatchObject({ fontFamily: typefaces.assessment, fontSize: "1.125rem" });
    expect(theme.typography.numeric.fontVariantNumeric).toBe("tabular-nums");
  });
});

function Probe() {
  const { setTheme } = useTheme();
  const theme = useMuiTheme();
  return (
    <Dialog open aria-labelledby="fixture-title">
      <h2 id="fixture-title">Fixture dialog</h2>
      <span>{theme.palette.mode}/{theme.direction}</span>
      <span dir="ltr">English answer</span>
      <button onClick={() => setTheme("dark")}>Dark</button>
      <button onClick={() => setTheme("light")}>Light</button>
      <button onClick={() => setTheme("system")}>System</button>
    </Dialog>
  );
}

describe("opt-in provider", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", vi.fn().mockImplementation(() => ({
      matches: true,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("preserves explicit Alert semantics, close behavior, and control state", () => {
    const onClose = vi.fn();
    render(
      <I18nProvider locale="en">
        <BandoraThemeProvider>
          <Alert>Saved</Alert>
          <Alert severity="warning" color="error" variant="filled" role="alert" onClose={onClose}>Retry</Alert>
          <Button loading>Saving</Button>
          <TextField label="Locked" slotProps={{ input: { readOnly: true } }} />
          <TextField label="Invalid" error helperText="Check this value" />
        </BandoraThemeProvider>
      </I18nProvider>,
    );
    expect(screen.getByRole("status").textContent).toBe("Saved");
    const alert = screen.getByRole("alert");
    expect(alert.classList.contains("MuiAlert-colorError")).toBe(true);
    expect(within(alert).getByRole("button", { name: "Close" }).querySelector("svg")?.classList.contains("lucide-x")).toBe(true);
    fireEvent.click(within(alert).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect((screen.getByRole("button", { name: "Saving" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("textbox", { name: "Locked" }) as HTMLInputElement).readOnly).toBe(true);
    expect(screen.getByRole("textbox", { name: "Invalid" }).getAttribute("aria-invalid")).toBe("true");
  });

  it("uses the existing mode authority and contains portals in the locale scope", () => {
    const originalDirection = document.documentElement.dir;
    const fixture = (locale: "fa" | "en") => (
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem storageKey="theme">
        <p>Outside scope</p>
        <I18nProvider locale={locale}>
          <BandoraThemeProvider><Probe /></BandoraThemeProvider>
        </I18nProvider>
      </ThemeProvider>
    );
    const view = render(fixture("fa"));
    const dialog = screen.getByRole("dialog", { name: "Fixture dialog" });
    const scope = dialog.closest("[data-bandora-mui]");
    expect(scope?.getAttribute("dir")).toBe("rtl");
    expect(screen.getByText("Outside scope").closest("[data-bandora-mui]")).toBeNull();
    expect(within(dialog).getByText("English answer").getAttribute("dir")).toBe("ltr");
    expect(screen.getByText("light/rtl")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(screen.getByText("dark/rtl")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Light" }));
    expect(screen.getByText("light/rtl")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "System" }));
    expect(screen.getByText("dark/rtl")).toBeTruthy();
    expect(localStorage.getItem("theme")).toBe("system");

    view.rerender(fixture("en"));
    expect(screen.getByText("dark/ltr")).toBeTruthy();
    expect(scope?.getAttribute("dir")).toBe("ltr");
    expect(document.documentElement.dir).toBe(originalDirection);
  });
});
