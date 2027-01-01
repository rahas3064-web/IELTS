import { useEffect, useState } from "react";
import { CalendarBlank as CalendarDays, Check } from "@/src/design-system/icons/phosphor";
import { api } from "@/src/lib/api-client";
import { useT } from "@/src/i18n";
import { EmptyStudyPlan, SavedPlanDashboard, type PlanActivity } from "./saved-plan-dashboard";
import type { ScheduleDay } from "./plan-setup-page";
import { CardSkeleton, ErrorState } from "@/components/features/bandora/panel/ui/states";

type SkillName = "listening" | "reading" | "writing" | "speaking";
type Plan = {
  chapterFrom: number | null;
  chapterTo: number | null;
  lessons: number;
  minuteMin: number;
  minuteMax: number;
  days: number;
  activeDays: number[];
  priority: SkillName[];
  today?: string;
  tasks?: PlanActivity[];
  targetBand?: number | null;
  dailyMinutes?: number | null;
  schedule?: ScheduleDay[];
  newerPlacement?: boolean;
};
type PlanState =
  | { status: "loading" | "error" | "empty" }
  | { status: "populated"; plan: Plan };

/** `/app/plan`: reads the saved plan. It does not write one. */
export function PlanPage() {
  const { t, digits } = useT();
  const [state, setState] = useState<PlanState>({ status: "loading" });
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api.get<{ plan: Plan | null }>("/api/plan", { signal: controller.signal })
      .then(({ plan }) => {
        if (controller.signal.aborted) return;
        setState(plan ? { status: "populated", plan } : { status: "empty" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [request]);

  function retry() {
    setState({ status: "loading" });
    setRequest((previous) => previous + 1);
  }

  const plan = state.status === "populated" ? state.plan : null;
  if (plan?.today && Array.isArray(plan.tasks)) return <SavedPlanDashboard today={plan.today} tasks={plan.tasks} targetBand={plan.targetBand} dailyMinutes={plan.dailyMinutes} scheduleDays={plan.schedule} newerPlacement={plan.newerPlacement} />;
  if (state.status === "empty") return <EmptyStudyPlan />;
  const band = (value: number | null) => (value == null ? "" : digits(value.toFixed(1)));
  return (
    <section className="bd-planpage">
      <header className="ods-section-head">
        <h2><CalendarDays aria-hidden="true" />{t("nav.plan")}</h2>
      </header>
      {state.status === "loading" ? <CardSkeleton /> : null}
      {state.status === "error" ? <ErrorState message={t("plan.loadError")} onRetry={retry} /> : null}
      {plan ? (
        <>
          <article className="bd-card bd-planpage__chapter">
            {plan.chapterFrom == null || plan.chapterTo == null
              ? t("plan.chapterOpen")
              : t("plan.chapter", { from: band(plan.chapterFrom), to: band(plan.chapterTo) })}
          </article>
          <div className="bd-planpage__stats">
            <p><strong>{digits(plan.lessons)}</strong><span>{t("plan.lessons")}</span></p>
            <p><strong dir="ltr">{digits(plan.minuteMin)}–{digits(plan.minuteMax)}</strong><span>{t("plan.minutes")}</span></p>
            <p><strong>{digits(plan.days)}</strong><span>{t("plan.days")}</span></p>
          </div>
          <h3 id="plan-week">{t("plan.week")}</h3>
          <ol className="bd-planpage__week" aria-labelledby="plan-week">
            {[0, 1, 2, 3, 4, 5, 6].map((day) => (
              <li key={day} data-on={plan.activeDays.includes(day)}>
                <span>{t(`plan.day.${day}`)}</span>
                {plan.activeDays.includes(day) && <><Check size={16} aria-hidden="true" /><span className="bd-sr">{t("plan.scheduled")}</span></>}
              </li>
            ))}
          </ol>
          {plan.priority.length > 0 && <>
            <h3 id="plan-priority">{t("plan.priority")}</h3>
            <ol className="bd-planpage__priority" aria-labelledby="plan-priority">
              {plan.priority.map((skill, i) => <li key={skill}><bdi>{digits(i + 1)}</bdi>{t(`placement.skill.${skill}`)}</li>)}
            </ol>
          </>}
        </>
      ) : null}
    </section>
  );
}
