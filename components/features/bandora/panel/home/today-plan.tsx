import { useT } from "@/src/i18n";
import type { FrameData } from "@/components/features/bandora/panel/shell/frame-context";
import { EmptyState } from "@/components/features/bandora/panel/ui/states";

/** Today's stored plan rows. Status is the database value, not activity inferred elsewhere. */
export function TodayPlan({ plan }: { plan: FrameData["planToday"] & NonNullable<FrameData["planDetails"]> }) {
  const { t, digits, locale } = useT();
  return (
    <section className="bd-card" aria-labelledby="home-plan-title">
      <h2 id="home-plan-title" className="bd-title">{t("home.planTitle")}</h2>
      {!plan.hasPlan ? <EmptyState message={t("home.planNone")} /> : null}
      {plan.hasPlan && plan.tasks.length === 0 ? <EmptyState message={t("home.planEmpty")} /> : null}
      {plan.tasks.length > 0 ? (
        <ul className="bd-hint">
          {plan.tasks.map((task) => (
            <li key={task.id}>
              <span>{locale === "fa" ? task.titleFa : task.titleEn}</span>
              {task.skill ? <span> · {t(`placement.skill.${task.skill}`)}</span> : null}
              <span> · {digits(task.minutes)} {t("plan.minutes")}</span>
              <span> · {t(`home.task.${task.status}`)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
