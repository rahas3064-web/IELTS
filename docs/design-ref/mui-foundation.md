# Bandora MUI foundation and component standards

Historical DS-003 and DS-004 were opt-in. As of 2026-12-23, the cool-white/ink navy/blue-gray palette is approved for the full Bandora learner experience, including the landing. The legacy foundation palette is retained only for compatibility; it is not the current visual authority. The public landing reads the shared light palette without mounting the MUI foundation provider. The existing `next-themes` instance owns Light, Dark and System and persists under `theme`. The bridge reads its resolved scheme and uses the existing locale for `lang`, `dir`, typography and the separate Emotion caches. No design-system showcase or product route is mounted by this work.

## Surface roles

`src/design-system/tokens.ts` defines the approved brand palette, Soft Semantic status roles, geometry, typography scale, and motion. For a secondary Paper surface, pass `data-bandora-surface="secondary"` to Paper. Pass the same explicit attribute to each Link, accent Typography, TextField or OutlinedInput that needs the adaptive role. Accent Typography also takes `data-bandora-accent="text"`. For the approved cool variant, accent text is `#405872` and resting outline `#718096`; the older foundation adaptation values `#49627D` and `#80776A` are historical compatibility values only. Keep the attribute off controls on ordinary paper or accent fill. When using an accent-filled Paper, use the `accent` surface value instead and use Ink on the light blue fill. Read-only fields retain their resting boundary on pointer hover. Focus, error, focused error and disabled selectors take precedence over the adaptive resting outline.

## Soft Semantic feedback

| Role | Light foreground / soft container | Dark foreground / soft container |
|---|---|---|
| Success | `#166534 / #E3EDE2` | `#9DCFB0 / #243B32` |
| Warning | `#92400E / #F5E9D1` | `#E6C08A / #403527` |
| Error | `#B42318 / #F4DFDF` | `#F0B4AE / #422C32` |
| Information | `#526C87 / #E8EEF4` | `#A6BCD3 / #293A4D` |

Standard and outlined Alerts share foreground and soft container. Outlined adds a 1px foreground border. Filled uses the generic palette status foreground as the fill, with light Paper or dark Background as text, icon and action foreground. Warning is a functional status role. Lucide icons use the effective status from color or severity. Use meaningful status message text. Default announcement is polite through the status role. Reserve explicit `role="alert"` for urgent messages. Keep existing Sonner authority for notifications.

## Geometry and elevation

Spacing is based on 4px. Preferred steps are 4, 8, 12, 16, 24, 32, 48, and 64px. Standard targets are 44px. A full-width or explicitly marked contained primary mobile action uses 48px below 768px. Mark a non-full-width action with `data-bandora-action="primary"`. The existing navigation breakpoint remains 960px. Controls and dropdowns use 8px, Cards and Popovers 12px, Dialogs 16px, and pills 999px. Dialog slots use 24px desktop and 16px mobile padding, with shared-edge spacing avoided between sections. Backdrops use black at 0.32 light and 0.56 dark opacity.

| Level | Assignment | Light | Dark |
|---|---|---|---|
| 0 | Flat forms, cards and buttons | none | none |
| 1 | Optional raised surface | 0 1px 3px rgba(26,35,50,0.08) | 0 1px 3px rgba(0,0,0,0.24) |
| 2 | Menu, Select dropdown and Popover | 0 2px 6px rgba(26,35,50,0.10) | 0 2px 6px rgba(0,0,0,0.32) |
| 3 | Dialog and Drawer paper | 0 4px 12px rgba(26,35,50,0.12) | 0 4px 12px rgba(0,0,0,0.40) |

A bare Modal supplies behavior and backdrop. Use Paper at level 3 for a custom modal surface. Higher MUI indices remain flat. Paper backgrounds are exact scheme colors without dark elevation overlays. Shadow strength awaits browser showcase approval.

## Balanced Editorial typography

Sizes below are desktop/mobile in px at a 16px root, then weight. Display 48/36 (600); H1 32/28 (600); H2 26/24 (600); H3 22/20 (600); H4 18/18 (500); Subtitle 16/16 (500); Body Large 18/18 (400); Body 16/16 (400); Body Small 14/14 (400); Button 14/14 (600); Caption 12/12 (400); Assessment 18/16 (400).

Use Playfair Display and Newsreader for English, Estedad and Vazirmatn for Persian, and Newsreader for assessment text. Body line heights are 1.6 EN and 1.9 FA. Heading line heights are 1.25 EN and 1.45 FA; assessment is 1.65. MUI h5/h6 use H4 visual metrics, subtitle2 uses Subtitle. The unused all-caps MUI label variant retains its library defaults. Display defaults to a paragraph. Use the appropriate semantic element independently of the visual variant. Numeric uses body metrics with tabular figures where the font supports them. Assessment content can set its own LTR direction. The existing wordmark and font assets remain in place. Font-feature support and computed fallback across mixed-script samples need showcase verification.

## Interaction and accessibility

No default ripple. Standard controls use a 2px keyboard focus outline with 2px offset. Selected rows use an inset border and a start-edge marker; selected buttons/tabs also underline text where applicable. Press states retain control geometry. Primary light rest/hover/pressed use `#3F5C4B / #344E3F / #2B4235`. Dark hover and press mix primary with white at 8% and 16%, yielding `rgb(171, 191, 167)` and `rgb(178, 197, 175)`. Neutral hover and press overlays use scheme text at 6% and 12%. The light disabled reference uses Beige and input outline. The dark treatment uses secondary surface and secondary text.

Motion uses 120ms hover, 100ms press, immediate focus, 150ms choice controls, 180ms Menu/Popover, 150ms Tooltip, 250/180ms Dialog opening/closing, 400ms progress, and 200ms surface theme transitions. Easing is `cubic-bezier(0.22, 1, 0.36, 1)`. The MUI theme follows system reduced motion and scoped CSS removes nonessential animations and transitions. Existing educational and landing motion is outside this scope.

## Cascade and verification boundaries

Direction-specific caches put modular MUI rules inside the outer `mui` layer. Cascade order is `theme, base, mui, components, utilities`. Continue using the existing Tailwind reset. Unlayered legacy rules and inline declarations still outrank normal layered declarations. Use MUI components without legacy panel control classes.

Modal, Dialog, Popover and Popper default into the locale scope. Preserve embedded `dir="ltr"` and place overlays within the opted-in surface that owns scrolling. Verify behavior for scrollable or transformed layouts as they are adopted.

The known Tailwind arbitrary-property warnings from tooling text and the React client-rendered bootstrap-script warning from `next-themes` are outside this scope. No warning suppression, global reset changes, or provider preference changes are part of DS-004.

### Scoped overlays and mixed-script typography

Use MUI Drawer anchor `left` for logical start and `right` for logical end in both locales. The existing RTL engine mirrors the rendered edge. Resolve an anchor once when opening and keep it through the exit transition.

Modal portals stay in their locale scope. While a scoped MUI Modal is active, the provider also locks the document scroll owner, preserves the classic scrollbar gutter where needed, and releases the lock after the last modal exits or its scope unmounts. Explicit MUI scroll-lock opt-out is respected.

English headings, body and assessment styles retain their primary faces. Their Arabic-script-only fallback uses the existing local Vazirmatn assets for Persian glyphs. The fallback does not claim glyphs in the Latin range.
