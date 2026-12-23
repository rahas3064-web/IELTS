import { useId, useState } from "react";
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
  const activeDays = week.days.filter((item) => item.activities.length > 0).length;
  const [selected, setSelected] = useState(week.today);
  const id = useId();
  const date = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", { timeZone: "Asia/Tehran", month: "short", day: "numeric" });
  const number = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", { timeZone: "Asia/Tehran", day: "numeric" });
  const day = week.days.find((item) => item.date === selected) ?? week.days[0];
  const weekday = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-GB", { timeZone: "Asia/Tehran", weekday: "short" });
  const compact = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-GB", { timeZone: "Asia/Tehran", weekday: "narrow" });
  const clock = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });

  return (
    <section className="bd-card" aria-labelledby="home-week-title">
      <div className="vr-week-heading">
        <h2 id="home-week-title" className="bd-title">{t("home.weekTitle")}</h2>
        {activeDays > 0 && <span>{digits(activeDays)} {locale === "fa" ? "روز مطالعه" : activeDays === 1 ? "study day" : "study days"}</span>}
      </div>
      <div className="bd-week" role="tablist" aria-label={t("home.weekTitle")}>
        {week.days.map((item, index) => {
          const label = weekday.format(tehranNoon(item.date));
          const on = item.date === day?.date;
          return (
            <button
              key={item.date}
              type="button"
              role="tab"
              id={`${id}-${item.date}`}
              aria-controls={id}
              aria-label={`${label} ${date.format(tehranNoon(item.date))}`}
              aria-current={item.date === week.today ? "date" : undefined}
              tabIndex={on ? 0 : -1}
              onKeyDown={(event) => {
                const delta = locale === "fa" ? -1 : 1;
                const next = event.key === "Home" ? 0 : event.key === "End" ? week.days.length - 1
                  : event.key === "ArrowRight" ? index + delta : event.key === "ArrowLeft" ? index - delta : null;
                if (next === null) return;
                event.preventDefault();
                const target = week.days[(next + week.days.length) % week.days.length];
                setSelected(target.date);
                document.getElementById(`${id}-${target.date}`)?.focus();
              }}
              className="bd-week__day"
              aria-selected={on}
              data-selected={on ? "true" : "false"}
              data-active={item.activities.length > 0 ? "true" : "false"}
              onClick={() => setSelected(item.date)}
            >
              <span className="ods-day-full">{label}</span>
              <span className="ods-day-short">{compact.format(tehranNoon(item.date))}</span>
              <time dateTime={item.date}>{number.format(tehranNoon(item.date))}</time>
              {item.activities.length > 0 ? <span className="bd-week__mark" aria-hidden /> : null}
            </button>
          );
        })}
      </div>
      {day ? (
        <div role="tabpanel" id={id} aria-labelledby={`${id}-${day.date}`} tabIndex={0}>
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
