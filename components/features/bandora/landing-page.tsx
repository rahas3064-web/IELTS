import { useCallback, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { nextFaq, type Lang, type Timeline } from "@/components/features/bandora/content";
import { BandoraHeader, BandoraFooter } from "@/components/features/bandora/header";
import { BandoraHero } from "@/components/features/bandora/hero";
import { BandoraFeatures, BandoraHow, BandoraPhilosophy, BandoraTrust } from "@/components/features/bandora/story";
import { BandoraFaq, BandoraFinalCta, BandoraPricing } from "@/components/features/bandora/plans";
import { useBandoraMotion, useMobileWidth } from "@/components/features/bandora/use-bandora-motion";
import "@/components/features/bandora/landing.css";
import "@/components/features/bandora/fonts.css";
import { landingPalette } from "./landing-palette";

const page: CSSProperties = {
  ...landingPalette,
  fontFamily: "'Vazirmatn',sans-serif",
  color: "var(--landing-ink)",
  background: "var(--landing-bg)",
  fontSize: 17,
  lineHeight: 1.9,
  overflowX: "hidden",
};

export function LandingPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const mobile = useMobileWidth();
  const [menu, setMenu] = useState(false);
  const [lang, setLang] = useState<Lang>("FA");
  const [open, setOpen] = useState(0);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const navigate = useNavigate();
  const setTimelineState = useCallback((next: Timeline) => setTimeline(next), []);
  useBandoraMotion(rootRef, setTimelineState);

  function openAuth(tab: "login" | "signup") {
    setMenu(false);
    navigate(tab === "signup" ? "/signup" : "/login");
  }

  return (
    <div ref={rootRef} className="bandora-landing" dir="rtl" lang="fa" style={page}>
      <BandoraHeader
        mobile={mobile}
        menu={menu}
        lang={lang}
        onToggleMenu={() => setMenu((current) => !current)}
        onCloseMenu={() => setMenu(false)}
        onLang={setLang}
        onOpenLogin={() => void openAuth("login")}
        onOpenSignup={() => void openAuth("signup")}
      />
      <BandoraHero onSignup={() => void openAuth("signup")} />
      <BandoraTrust mobile={mobile} />
      <BandoraPhilosophy />
      <BandoraFeatures />
      <BandoraHow mobile={mobile} timeline={timeline} />
      <BandoraPricing onSignup={() => void openAuth("signup")} />
      <BandoraFaq open={open} onToggle={(index) => setOpen((current) => nextFaq(current, index))} />
      <BandoraFinalCta onSignup={() => void openAuth("signup")} />
      <BandoraFooter />
    </div>
  );
}
