import { getContrastRatio } from "@mui/material/styles";
import { expect, it } from "vitest";
import { createBandoraTheme } from "./theme";
import { learnerPalette } from "@/components/features/bandora/panel/ui/learner-palette";

it("keeps the existing foundation palette while applying the cool learner palette consistently", () => {
  const foundation = createBandoraTheme("light", "fa");
  const cool = createBandoraTheme("light", "fa", undefined, "cool");
  const learner = learnerPalette("light") as Record<string, string>;
  expect(foundation.palette.background.default).toBe("#F4EFE6");
  expect(cool.palette.background.default).toBe("#F2F5F8");
  expect(cool.palette.background.paper).toBe("#FFFFFF");
  expect(cool.palette.primary.main).toBe("#49627D");
  expect(learner["--vr-bg"]).toBe(cool.palette.background.default);
  expect(learner["--vr-surface"]).toBe(cool.palette.background.paper);
  expect(learner["--vr-primary"]).toBe(cool.palette.primary.main);
  expect(getContrastRatio(cool.palette.primary.main, cool.palette.primary.contrastText)).toBeGreaterThanOrEqual(4.5);
  expect(getContrastRatio(cool.palette.text.secondary, cool.palette.background.default)).toBeGreaterThanOrEqual(4.5);
});

it("does not recolor the dark palette", () => {
  const dark = createBandoraTheme("dark", "en", undefined, "cool");
  expect(dark.palette.background.default).toBe("#141B26");
  expect(dark.palette.primary.main).toBe("#A4BAA0");
});
