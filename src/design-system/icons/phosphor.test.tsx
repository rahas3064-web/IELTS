import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BdIcon } from "@/components/features/bandora/panel/icons/bd-icon";
import { CaretDown } from "./phosphor";

describe("Bandora icon weights and semantics", () => {
  it("uses Regular for unselected navigation and Duotone for selected navigation", () => {
    const regular = renderToStaticMarkup(<BdIcon name="node-lesson" active={false} />);
    const selected = renderToStaticMarkup(<BdIcon name="node-lesson" active />);
    expect(regular).toContain('data-icon-weight="regular"');
    expect(regular).not.toContain('opacity="0.2"');
    expect(selected).toContain('data-icon-weight="duotone"');
    expect(selected).toContain('opacity="0.2"');
  });

  it("uses Duotone for skills and keeps action icons decorative at the requested size", () => {
    const skill = renderToStaticMarkup(<BdIcon name="skill-listening" />);
    const action = renderToStaticMarkup(<CaretDown size={20} />);
    expect(skill).toContain('opacity="0.2"');
    expect(action).not.toContain('opacity="0.2"');
    expect(action).toContain('width="20"');
    expect(action).toContain('aria-hidden="true"');
    expect(action).toContain('focusable="false"');
  });
});
