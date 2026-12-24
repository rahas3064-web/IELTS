import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import { ThemeProvider } from "@mui/material/styles";
import rtlPlugin from "@mui/stylis-plugin-rtl";
import { useTheme } from "next-themes";
import { useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { prefixer } from "stylis";
import { useT } from "@/src/i18n";
import "@/components/features/bandora/fonts.css";
import "./persian-fallback.css";
import { observeDocumentScrollLock } from "./scroll-lock";
import { createBandoraTheme } from "./theme";

function createLayeredCache(direction: "ltr" | "rtl") {
  const cache = createCache({
    key: "bandora-" + direction,
    stylisPlugins: direction === "rtl" ? [prefixer, rtlPlugin] : undefined,
  });
  const insert = cache.insert;
  cache.insert = (selector, serialized, sheet, shouldCache) => {
    // MUI's modular rules use relative sublayers. Nest them under mui, as its
    // StyledEngineProvider does, without replacing our direction-specific cache.
    const layerOrderOnly = /^@layer\s+[^{]*$/.test(serialized.styles);
    const layered = layerOrderOnly
      ? serialized
      : { ...serialized, styles: "@layer mui {" + serialized.styles + "}" };
    return insert(selector, layered, sheet, shouldCache);
  };
  return cache;
}

const caches = { ltr: createLayeredCache("ltr"), rtl: createLayeredCache("rtl") };

const layerScopes = new WeakMap<Document, { count: number; initial: Set<HTMLStyleElement> }>();

function retainLayerOrder(document: Document) {
  const selector = "style[data-mui-layer-order]";
  let scope = layerScopes.get(document);
  if (!scope) {
    scope = { count: 0, initial: new Set(document.head.querySelectorAll<HTMLStyleElement>(selector)) };
    layerScopes.set(document, scope);
  }
  scope.count += 1;

  return () => {
    if (--scope.count > 0) return;
    // MUI 9 leaves its manually prepended layer-order tags after unmount.
    // The foundation owns the new matching declarations, not preexisting tags.
    for (const style of document.head.querySelectorAll<HTMLStyleElement>(selector)) {
      if (!scope.initial.has(style) && style.textContent?.startsWith("@layer theme, base, mui.global,")) {
        style.remove();
      }
    }
    layerScopes.delete(document);
  };
}


/** Opt-in boundary under the existing appearance and locale providers. */
export function BandoraThemeProvider({ children }: { children: ReactNode }) {
  const { locale, dir } = useT();
  const { resolvedTheme } = useTheme();
  const mode = resolvedTheme === "dark" ? "dark" : "light";
  const [scope, setScope] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => retainLayerOrder(document), []);
  useLayoutEffect(() => scope ? observeDocumentScrollLock(scope) : undefined, [scope]);
  const theme = useMemo(
    () => createBandoraTheme(mode, locale, scope ? () => scope : undefined, scope?.closest('.bd-learner[data-palette="cool"]') ? "cool" : "foundation"),
    [mode, locale, scope],
  );

  return (
    <div ref={setScope} lang={locale} dir={dir} data-bandora-mui={mode}>
      {scope && (
        <CacheProvider value={caches[dir]}>
          <ThemeProvider theme={theme}>{children}</ThemeProvider>
        </CacheProvider>
      )}
    </div>
  );
}
