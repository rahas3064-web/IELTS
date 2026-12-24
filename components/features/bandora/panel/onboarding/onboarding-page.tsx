import { useEffect, useRef, useState } from "react";
import { api } from "@/src/lib/api-client";
import { errorText, fieldErrorText } from "@/src/lib/error-message";
import { useAuth } from "@/src/auth/auth-provider";
import type { Me } from "@/src/auth/types";
import { useT } from "@/src/i18n";
import { ProgressDots } from "@/components/features/bandora/panel/onboarding/progress-dots";
import { Logo } from "@/components/features/bandora/panel/ui/logo";
import { GuestLocaleToggle } from "@/src/auth/guest-locale";
import { StepExamType } from "@/components/features/bandora/panel/onboarding/step-exam-type";
import { StepTarget } from "@/components/features/bandora/panel/onboarding/step-target";
import { PlacementIntro } from "./placement-intro";
import {
  emptyGoal,
  tehranToday,
  validateGoal,
  type ExamType,
  type GoalDraft,
  type GoalErrors,
} from "@/components/features/bandora/panel/onboarding/onboarding-rules";

type StepNumber = 1 | 2 | 3;
const TOTAL = 3;
const TITLES: Record<StepNumber, string> = {
  1: "onboarding.exam.title",
  2: "onboarding.goal.title",
  3: "onboarding.mode.title",
};
const LEADS: Record<StepNumber, string> = {
  1: "onboarding.exam.lead",
  2: "onboarding.goal.lead",
  3: "onboarding.mode.lead",
};

function goalFrom(me: Me): GoalDraft {
  const profile = me.profile;
  const precision = profile?.examDatePrecision === "exact" || profile?.examDatePrecision === "unknown" ? profile.examDatePrecision : null;
  return {
    target: profile?.targetBand ?? null,
    precision,
    date: precision === "exact" ? profile?.examDate ?? "" : "",
  };
}

/** Same screen as signup: logo and card, outside the panel. The three existing questions stay. */
export function OnboardingPage() {
  const i18n = useT();
  const { t } = i18n;
  const { me, setMe } = useAuth();
  const start = (me?.onboarding.step ?? 1) as StepNumber;
  const [step, setStep] = useState<StepNumber>(start);
  const [examType, setExamType] = useState<ExamType | null>(me?.profile?.examType ?? null);
  const [goal, setGoal] = useState<GoalDraft>(() => (me ? goalFrom(me) : emptyGoal()));
  const [goalErrors, setGoalErrors] = useState<GoalErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const today = tehranToday(new Date());

  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus();
  }, [step]);

  async function save(payload: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      setMe(await api.put<Me>("/api/onboarding", payload));
      return true;
    } catch (failure) {
      const dateProblem = fieldErrorText(failure, "examDate", i18n);
      if (dateProblem) setGoalErrors({ examDate: dateProblem });
      else setError(errorText(failure, i18n));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function next() {
    if (busy) return;
    if (step === 1 && examType) {
      if (await save({ step: 1, examType })) setStep(2);
    } else if (step === 2) {
      const result = validateGoal(goal, today);
      if (!result.ok) {
        setGoalErrors(Object.fromEntries(Object.entries(result.errors).map(([field, key]) => [field, t(key)])));
        return;
      }
      setGoalErrors({});
      if (await save(result.payload)) setStep(3);
    }
  }

  if (step === 3) return <PlacementIntro onOnboardingBack={() => setStep(2)} />;

  const ready = step === 1 ? examType !== null : true;

  return (
    <main className="bd-auth">
      <GuestLocaleToggle />
      <Logo href="/" />
      <section className="bd-card bd-auth__card" aria-labelledby="onboarding-title">
        <ProgressDots current={step} total={TOTAL} />
        <h1 id="onboarding-title" className="bd-title" tabIndex={-1} ref={heading}>{t(TITLES[step])}</h1>
        <p className="bd-sub bd-auth__lead">{t(LEADS[step])}</p>
        {error ? <p className="bd-alert" role="alert">{error}</p> : null}
        {step === 1 ? <StepExamType value={examType} onChange={setExamType} /> : null}
        {step === 2 ? <StepTarget draft={goal} errors={goalErrors} today={today} onChange={setGoal} /> : null}
        <button type="button" className="bd-btn bd-btn--solid bd-btn--block" disabled={busy || !ready} onClick={() => void next()}>
          {busy ? t("common.saving") : t("common.next")}
        </button>
        {step > 1 ? (
          <button type="button" className="bd-linkbtn" disabled={busy} onClick={() => setStep((step - 1) as StepNumber)}>
            {t("common.back")}
          </button>
        ) : null}
      </section>
    </main>
  );
}
