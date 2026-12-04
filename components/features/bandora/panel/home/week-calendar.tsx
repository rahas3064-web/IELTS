import { useState } from "react";
import { useT } from "@/src/i18n";
import type { FrameData } from "@/components/features/bandora/panel/shell/frame-context";
import { EmptyState } from "@/components/features/bandora/panel/ui/states";

type Activity = FrameData["week"]["days"][number]["activities"][number];

function tehranNoon(day: string) {
  return new Date(`${day}T12:00:00+03:30`);
}

function activityTitle(activity: Activity, locale: string, t: (key: string) => string) {
  const skill = activity.skill ? t(`placement.skill.${activity.skill}`) : "";
  if (locale === "fa") return activity.titleFa || skill || t(`activity.${activity.type}`);
  return activity.titleEn || activity.titleFa || skill || t(`activity.${activity.type}`);
}

/** Seven Tehran days. Selecting one lists only that day's persisted completions. */
export function WeekCalendar({ week }: { week: FrameData["week"] }) {
  const { t, digits, locale } = useT();
  const [selected, setSelected] = useState(week.today);
  const day = week.days.find((item) => item.date === selected) ?? week.days[0];
  const weekday = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-GB", { timeZone: "Asia/Tehran", weekday: "short" });
  const clock = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });

  return (
    <section className="bd-card" aria-labelledby="home-week-title">
      <h2 id="home-week-title" className="bd-title">{t("home.weekTitle")}</h2>
      <div className="bd-week" role="tablist" aria-label={t("home.weekTitle")}>
        {week.days.map((item) => {
          const label = weekday.format(tehranNoon(item.date));
          const on = item.date === day?.date;
          return (
            <button
              key={item.date}
              type="button"
              role="tab"
              className="bd-week__day"
              aria-selected={on}
              data-selected={on ? "true" : "false"}
              data-active={item.activities.length > 0 ? "true" : "false"}
              onClick={() => setSelected(item.date)}
            >
              <span>{label}</span>
              {item.activities.length > 0 ? <span className="bd-week__mark" aria-hidden /> : null}
            </button>
          );
        })}
      </div>
      {day ? (
        <div role="tabpanel" aria-label={t("home.weekDay", { day: weekday.format(tehranNoon(day.date)) })}>
          {day.activities.length === 0 ? <EmptyState message={t("home.weekDayEmpty")} /> : (
            <ul className="bd-hint">
              {day.activities.map((activity) => (
                <li key={`${activity.type}-${activity.sourceId}`}>
                  <span>{t(`activity.${activity.type}`)}</span>
                  <span> · {activityTitle(activity, locale, t)}</span>
                  {activity.completedAt ? <span className="bd-num"> · {digits(clock.format(new Date(activity.completedAt)))}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
