import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, Paper, Radio } from "@mui/material";
import { CaretLeft as ChevronLeft, CaretRight as ChevronRight, ClipboardText as ClipboardList, Timer } from "@/src/design-system/icons/phosphor";
import { api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { Logo } from "@/components/features/bandora/panel/ui/logo";
import { ProgressDots } from "./progress-dots";
import { PLACEMENT_TIMES, placementStep, type PlacementMode } from "./onboarding-rules";
import "./placement-intro.css";

const modes = ["quick", "full"] as const;
const copy = {
  fa: {
    title: "از کجا شروع کنیم؟", lead: "نوع تعیین‌سطحت رو انتخاب کن.",
    exam: "نوع آزمون", recommended: "پیشنهاد برای شروع",
    quick: "تعیین‌سطح سریع", full: "تعیین‌سطح کامل",
    quickPurpose: "برای وقتی که می‌خوای در زمان کمتری تعیین‌سطح بدی.",
    fullPurpose: "برای وقتی که می‌خوای برای هر بخش وقت بیشتری داشته باشی.",
    time: "زمان تقریبی", skills: "مهارت‌ها",
    skillList: "شنیدن، خواندن، نوشتن و صحبت‌کردن",
    start: "شروع تعیین‌سطح", skip: "فعلاً تمرین کنم",
    resumeTitle: "تعیین‌سطحت رو ادامه بده", resumeLead: "یک تعیین‌سطح ناتمام داری. از همان بخش ادامه بده.",
    resume: "ادامهٔ تعیین‌سطح", disclaimer: "نتیجه، نمرهٔ رسمی آیلتس نیست.",
  },
  en: {
    title: "Where should we start?", lead: "Choose how you’d like to take your placement test.",
    exam: "Test type", recommended: "Recommended to start",
    quick: "Quick placement", full: "Full placement",
    quickPurpose: "A shorter session when you’re short on time.",
    fullPurpose: "A longer session with more time for each section.",
    time: "Estimated time", skills: "Skills",
    skillList: "Listening, reading, writing and speaking",
    start: "Start placement", skip: "Practise for now",
    resumeTitle: "Continue your placement", resumeLead: "Pick up where you left off in your unfinished test.",
    resume: "Resume placement", disclaimer: "Your result is an estimate, not an official IELTS score.",
  },
} as const;

/** The shared choice for onboarding step 3 and the learner's placement entry. */
export function PlacementIntro({ onOnboardingBack }: { onOnboardingBack?: () => void } = {}) {
  return (
    <div className="bd-learner" data-palette="cool">
      <BandoraThemeProvider><PlacementChoice onOnboardingBack={onOnboardingBack} /></BandoraThemeProvider>
    </div>
  );
}

function PlacementChoice({ onOnboardingBack }: { onOnboardingBack?: () => void }) {
  const i18n = useT();
  const { t, dir, locale, digits } = i18n;
  const c = copy[locale];
  const { me } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<PlacementMode>(me?.profile?.placementMode ?? "quick");
  const [attempt, setAttempt] = useState<"loading" | "new" | "resume" | "error">("loading");
  const [availability, setAvailability] = useState<"placement" | "familiarization" | "unavailable" | null>(null);
  const fa = i18n.locale === "fa";
  const familiar = availability === "familiarization";
  const unavailable = availability === "unavailable";
  const [reload, setReload] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const examType = me?.profile?.examType;
  const target = me?.profile?.targetBand;
  const BackIcon = dir === "rtl" ? ChevronRight : ChevronLeft;

  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(() => {
    const controller = new AbortController();
    setAttempt("loading");
    setError(null);
    api.get<{ attempt: { id: string; familiarization?: boolean } | null; availability?: "placement" | "familiarization" | "unavailable" }>("/api/placement/current", { signal: controller.signal })
      .then(({ attempt, availability }) => {
        if (!controller.signal.aborted) {
          setAttempt(attempt ? "resume" : "new");
          setAvailability(attempt?.familiarization ? "familiarization" : availability ?? "placement");
        }
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setError(failure);
          setAttempt("error");
        }
      });
    return () => controller.abort();
  }, [reload]);

  async function go(toPractice: boolean) {
    if (busy || (!toPractice && attempt !== "resume" && attempt !== "new")) return;
    if (!examType) {
      navigate("/app/onboarding");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const destination = toPractice ? "/app/practice" : attempt === "resume" ? "/app/placement" : "/app/placement?mode=" + mode;
      if (onOnboardingBack) {
        const chosen = toPractice || attempt === "resume" ? null : mode;
        await api.put("/api/onboarding", placementStep(chosen));
        // Load the destination with the persisted profile so the onboarding guard cannot redirect the old screen.
        window.location.replace(import.meta.env.BASE_URL.replace(/\/$/, "") + destination);
        return;
      }
      navigate(destination);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box component="main" className="bd-placement-choice" sx={(theme) => ({
      "--choice-bg": theme.palette.background.default,
      "--choice-paper": theme.palette.background.paper,
      "--choice-text": theme.palette.text.primary,
      "--choice-muted": theme.palette.text.secondary,
      "--choice-border": theme.palette.divider,
      "--choice-primary": theme.palette.primary.main,
      "--choice-action": theme.palette.mode === "light" ? theme.palette.text.primary : theme.palette.primary.main,
      "--choice-on-action": theme.palette.mode === "light" ? theme.palette.background.paper : theme.palette.primary.contrastText,
    })}>
      <Paper component="header" variant="outlined" className="bd-placement-choice__bar">
        <Logo />
        {onOnboardingBack ? <ProgressDots current={3} total={3} /> : null}
        <Button color="inherit" onClick={onOnboardingBack ?? (() => navigate("/app"))} disabled={busy}>
          <BackIcon size={18} aria-hidden /> {t("common.back")}
        </Button>
      </Paper>
      <section className="bd-placement-choice__content" aria-labelledby="placement-choice-title">
        <h1 id="placement-choice-title" ref={heading} tabIndex={-1}>{familiar ? (fa ? "آشنایی با آزمون" : "Test familiarization") : attempt === "resume" ? c.resumeTitle : c.title}</h1>
        <p className="bd-placement-choice__lead">{familiar ? (fa ? "پنج سؤال نمونه، بدون تعیین نمره." : "Five sample questions, without a placement score.")
          : unavailable && attempt !== "resume" ? (fa ? "تعیین‌سطح فعلاً در دسترس نیست. می‌توانی تمرین را شروع کنی." : "Placement is currently unavailable. You can start with practice.")
          : attempt === "resume" ? c.resumeLead : c.lead}</p>
        {examType ? (
          <div className="bd-placement-choice__context">
            <span>{c.exam}: {t("onboarding.exam." + examType)}</span>
            {target != null ? <span>{t("placementIntro.tag.target", { n: digits(target.toFixed(1)) })}</span> : null}
          </div>
        ) : null}
        {attempt === "loading" ? <p role="status">{t("state.loading")}</p> : null}
        {attempt === "new" && examType && availability === "placement" ? (
          <fieldset className="bd-placement-choice__grid" disabled={busy}>
            <legend className="bd-sr">{c.lead}</legend>
            {modes.map((option) => (
              <Paper component="article" variant="outlined" key={option} data-selected={mode === option} className="bd-placement-choice__card">
                <div className="bd-placement-choice__card-head">
                  <div className="bd-placement-choice__card-text">
                    <div className="bd-placement-choice__card-title">
                      <Radio name="placement-mode" value={option} checked={mode === option} onChange={() => setMode(option)} disabled={busy}
                        slotProps={{ input: { id: "placement-mode-" + option } }} />
                      <h2><label htmlFor={"placement-mode-" + option}>{c[option]}</label></h2>
                    </div>
                    <p>{option === "quick" ? c.quickPurpose : c.fullPurpose}</p>
                    {option === "quick" ? <span className="bd-placement-choice__tag">{c.recommended}</span> : null}
                  </div>
                  <span className="bd-placement-choice__object" data-shape={option} aria-hidden="true">
                    {option === "quick" ? <Timer weight="duotone" size={36} /> : <ClipboardList weight="duotone" size={36} />}
                  </span>
                </div>
                <dl>
                  <div><dt>{c.time}</dt><dd>{t("placementIntro.minutes", { n: PLACEMENT_TIMES[option].total })}</dd></div>
                  <div><dt>{c.skills}</dt><dd>{c.skillList}</dd></div>
                </dl>
              </Paper>
            ))}
          </fieldset>
        ) : null}
        {error ? <Alert severity="error" className="bd-placement-choice__error"
          action={attempt === "error" ? <Button onClick={() => setReload((count) => count + 1)}>{t("state.retry")}</Button> : undefined}>
            {errorText(error, i18n)}
        </Alert> : null}
        {(attempt === "new" && !unavailable) || attempt === "resume" ? (
          <Button className="bd-placement-choice__start" variant="contained" disabled={busy} onClick={() => void go(false)}>
            {busy ? t("common.saving") : !examType ? t("common.next") : familiar ? (attempt === "resume" ? (fa ? "ادامهٔ آشنایی" : "Resume introduction") : (fa ? "شروع آشنایی" : "Start introduction")) : attempt === "resume" ? c.resume : c.start}
          </Button>
        ) : null}
        <Button color="inherit" disabled={busy} onClick={() => void go(true)}>{c.skip}</Button>
        {availability === "placement" && <p className="bd-placement-choice__fine">{c.disclaimer}</p>}
      </section>
    </Box>
  );
}
