import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { streakStep } from "@/components/features/bandora/use-bandora-motion";

const css = readFileSync(new URL("./motion.css", import.meta.url), "utf8");
const path = readFileSync(new URL("./home-page.tsx", import.meta.url), "utf8");
const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));

describe("panel motion", () => {
  it("keeps the ease curve and accessible activity disclosure without connecting lines", () => {
    expect(css).toContain("cubic-bezier(.22, 1, .36, 1)");
    expect(css).toContain("bd-fade 300ms");
    expect(path).toContain('variant="text" sx={{ minHeight: 44, justifySelf: "start" }} aria-label=');
    expect(path).toContain('aria-controls="vr-station-details"');
    expect(path).toContain('aria-expanded={selected}');
    expect(path).not.toContain("bd-path__seg");
  });

  it("drops loops under reduced motion and fades the rest", () => {
    expect(reduced).toContain(".bd-path__item[data-state=\"current\"] .bd-path__hit");
    expect(reduced).toContain(".bd-lesson__almost");
    expect(reduced).toContain("animation: none !important");
    expect(reduced).toContain("animation: bd-fade 200ms ease-out !important");
  });

  it("steps the streak once and skips the step when motion is reduced", () => {
    expect(streakStep(8, true, false)).toEqual({ from: 7, to: 8 });
    expect(streakStep(1, true, true)).toEqual({ from: 1, to: 1 });
    expect(streakStep(1, false, false)).toEqual({ from: 1, to: 1 });
  });
});
