import { Wordmark } from "@/components/features/bandora/wordmark";
import type { CSSProperties, MouseEvent } from "react";
import Link from "@/components/link";
import { CTA, langColors, type Lang } from "@/components/features/bandora/content";

export const playfair = "'Playfair Display',serif";
export const estedad = "'Estedad','Vazirmatn',sans-serif";

export function Logo({ style }: { style?: CSSProperties }) {
  return (
    <a href="#top" style={{ fontFamily: playfair, fontSize: 28, fontWeight: 600, color: "var(--landing-ink)", lineHeight: 1, direction: "ltr", ...style }}>
      <Wordmark />
    </a>
  );
}

export function LangToggle({ lang, onChange, menu }: { lang: Lang; onChange: (lang: Lang) => void; menu?: boolean }) {
  const colors = langColors(lang);
  const button = (background: string, color: string): CSSProperties => ({
    border: 0,
    cursor: "pointer",
    padding: menu ? "6px 16px" : "3px 12px",
    font: "inherit",
    background,
    color,
  });
  return (
    <div style={{ display: "flex", border: "1px solid var(--landing-border)", borderRadius: 4, overflow: "hidden", fontSize: menu ? 14 : 13, direction: "ltr", fontFamily: playfair }}>
      <button type="button" onClick={() => onChange("FA")} style={button(colors.faBg, colors.faFg)}>FA</button>
      <button type="button" onClick={() => onChange("EN")} style={button(colors.enBg, colors.enFg)}>EN</button>
    </div>
  );
}

export function SignupLink({ className, style, children, onClick, onOpen }: { className?: string; style?: CSSProperties; children: string; onClick?: () => void; onOpen?: () => void }) {
  return (
    <Link
      href={CTA.signup}
      className={className}
      style={style}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.();
        if (!onOpen) return;
        event.preventDefault();
        onOpen();
      }}
    >
      {children}
    </Link>
  );
}

export function LoginLink({ style, onClick, onOpen }: { style?: CSSProperties; onClick?: () => void; onOpen?: () => void }) {
  return (
    <Link
      href={CTA.login}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.();
        if (!onOpen) return;
        event.preventDefault();
        onOpen();
      }}
      style={{ color: "var(--landing-ink)", ...style }}
    >
      ورود
    </Link>
  );
}
