import { Alert, Button, LinearProgress, Paper, Skeleton, Typography } from "@mui/material";
import { ArrowUpLeft, ArrowUpRight, BookOpen, CalendarBlank as CalendarDays, Check, Clock as Clock3, Fire as Flame, TrendUp as TrendingUp } from "@/src/design-system/icons/phosphor";
import { Link } from "react-router-dom";
import { useT } from "@/src/i18n";
import type { FrameValue } from "../shell/frame-context";
import "./returning-dashboard.css";

const copy = {
  fa: {
    today: "برنامهٔ امروز", plan: "برنامهٔ مطالعه", retry: "تلاش دوباره", error: "دریافت برنامه ممکن نشد.",
    placement: "شروع تعیین سطح", practice: "رفتن به تمرین‌ها", mock: "شبیه‌سازی آزمون",
    start: "از تعیین سطح شروع کن", noPlan: "امروز برنامه‌ای نداری", freeDay: "امروز برنامه‌ای نداری", done: "برنامهٔ امروز کامل شد",
    completed: "انجام شده", minutes: "دقیقه", streak: "روزهای پیاپی",
    progress: "پیشرفت این هفته", detail: "جزئیات پیشرفت", activeDays: "روز مطالعه",
    activities: "فعالیت کامل‌شده", startStreak: "با یک تمرین امروز شروع کن.", pending: "در انتظار", skipped: "رد شده", remaining: "باقی‌مانده", day: "روز", unavailable: "دریافت آمار ممکن نشد.",
    next: "قدم بعدی", fullPlan: "برنامهٔ کامل", noTasks: "بدون برنامه", tasks: "فعالیت‌های امروز",
    practiceHint: "برای شروع، یک تمرین از مهارت دلخواهت انتخاب کن.", reviewPlan: "برنامه‌ات را بررسی کن", view: "مشاهده",
    studiedToday: "امروز مطالعه‌ات را انجام دادی.", recordLabel: "رکورد شخصی",
  },
  en: {
    today: "Today's plan", plan: "Study plan", retry: "Try again", error: "Couldn't load your plan.",
    placement: "Start placement", practice: "Go to practice", mock: "Open mock test",
    start: "Start with placement", noPlan: "No study plan yet", freeDay: "Nothing scheduled today", done: "Today's plan is complete",
    completed: "completed", minutes: "min", streak: "Day streak",
    progress: "This week's progress", detail: "View progress", activeDays: "Study days",
    activities: "Completed activities", startStreak: "Start with one practice today.", pending: "To do", skipped: "Skipped", remaining: "left", day: "days", unavailable: "Couldn't load your stats.",
    next: "Next up", fullPlan: "Full plan", noTasks: "Nothing scheduled", tasks: "Today's activities",
    practiceHint: "Pick a skill to practice today.", reviewPlan: "Review your schedule", view: "View",
    studiedToday: "You’ve studied today.", recordLabel: "Personal best",
  },
} as const;

type Props = Pick<FrameValue, "data" | "loading" | "failed"> & { retry: () => void; assessed: boolean };

export function ReturningDashboard({ data, loading, failed, retry, assessed }: Props) {
  const { locale, digits, t } = useT();
  const c = copy[locale];
  const Arrow = locale === "fa" ? ArrowUpLeft : ArrowUpRight;
  const plan = data?.planDetails ? { ...data.planToday, ...data.planDetails } : undefined;
  const total = plan?.total ?? 0;
  const done = plan?.done ?? 0;
  const tasks = [...(plan?.tasks ?? [])].sort((a, b) => a.sort - b.sort);
  const pending = tasks.filter((task) => task.status === "pending");
  const next = pending[0];
  const otherTasks = [...pending.slice(1), ...tasks.filter((task) => task.status !== "pending")].slice(0, 2);
  const remaining = pending.reduce((minutes, task) => minutes + task.minutes, 0);
  const planComplete = total > 0 && done === total;
  const taskTitle = (task: (typeof tasks)[number]) => locale === "fa" ? task.titleFa : task.titleEn;
  const statusLabels = { pending: c.pending, done: c.completed, skipped: c.skipped };
  const starter = !assessed && !next && !planComplete ? data?.starterPractice : null;
  const destination = next
    ? next.kind === "mock" ? "/app/mock" : next.kind === "placement" ? "/app/placement/intro"
      : next.setId ? "/app/plan" : next.skill ? "/app/practice?skill=" + encodeURIComponent(next.skill) : "/app/plan"
    : starter ? "/app/practice?set=" + encodeURIComponent(starter.id)
      : assessed || planComplete ? "/app/practice" : "/app/placement/intro";
  const action = destination === "/app/plan" ? c.plan : destination === "/app/mock" ? c.mock
    : destination === "/app/placement/intro" ? c.placement : c.practice;
  const title = next ? taskTitle(next)
    : planComplete ? c.done : plan?.hasPlan ? c.freeDay : starter ? locale === "fa" ? starter.titleFa : starter.titleEn : assessed ? c.noPlan : c.start;
  const planLink = destination !== "/app/plan" && (assessed || plan?.hasPlan);
  const minutes = (value: number) => `${digits(value)} ${c.minutes}`;
  const days = (value: number) => locale === "en" && value === 1 ? "day" : c.day;
  const week = data?.week?.days;
  const activeDays = week?.filter((day) => day.activities.length > 0).length;
  const completed = week?.reduce((count, day) => count + day.activities.length, 0);
  const weekday = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en", { weekday: "short", timeZone: "UTC" });

  return (
    <div className="rd-dashboard">
      <Paper component="section" aria-labelledby="rd-today-title" variant="outlined" className="rd-today">
        <div className="rd-card-head">
          <h2 id="rd-today-title"><CalendarDays aria-hidden="true" />{c.today}</h2>
          {planLink && plan?.hasPlan && !failed && <Button component={Link} to="/app/plan" className="rd-link">
            {c.fullPlan}<Arrow size={16} aria-hidden="true" />
          </Button>}
        </div>
        {failed ? <Alert severity="error" action={<Button onClick={retry}>{c.retry}</Button>}>{c.error}</Alert>
          : loading && !data ? <Skeleton variant="rounded" height={72} />
          : <>
            <div className="rd-today-task">
              <span className="rd-next-label"><BookOpen size={15} aria-hidden="true" />{c.next}</span>
              <Typography component="h3" variant="h2">{title}</Typography>
              {starter && <p>{t("placement.skill.reading")} · {digits(starter.minutes)} {locale === "fa" ? "دقیقه" : "min"}</p>}
              {next?.skill && <p>{t("placement.skill." + next.skill)}</p>}
              {!next && !planComplete && assessed && <p>{c.practiceHint}</p>}
              <div className="rd-actions">
                <Button component={Link} to={destination} variant="contained" className="rd-primary-action">{action}<Arrow size={17} aria-hidden="true" /></Button>
                {next && <span className="rd-duration"><Clock3 size={16} aria-hidden="true" />{minutes(next.minutes)}</span>}
              </div>
            </div>
            {total > 0 && <div className="rd-plan-completion">
              <div className="rd-plan-meta"><strong>{locale === "fa"
                ? `${digits(done)} از ${digits(total)} فعالیت انجام شده`
                : `${digits(done)} of ${digits(total)} activities completed`}</strong>
              {remaining > 0 && <span>{minutes(remaining)} {c.remaining}</span>}</div>
              <LinearProgress variant="determinate" value={Math.min(100, done / total * 100)} aria-label={c.today} />
            </div>}
            {total === 0 && assessed && <div className="rd-plan-completion">
              <div className="rd-plan-meta"><strong>{c.tasks}</strong><span>{c.noTasks}</span></div>
              <span className="rd-empty-track" aria-hidden="true" />
            </div>}
            {!assessed && !plan?.hasPlan && destination === "/app/placement/intro" && (
              <Button component={Link} to="/app/practice" className="rd-link">{c.practice}<Arrow size={16} aria-hidden="true" /></Button>
            )}
            {otherTasks.length > 0 && <ul className="rd-other-tasks">
              {otherTasks.map((task) => <li key={task.id} data-status={task.status}>
                <span className="rd-task-icon">{task.status === "done" ? <Check size={18} aria-hidden="true" /> : <CalendarDays size={18} aria-hidden="true" />}</span>
                <span className="rd-task-copy"><strong>{taskTitle(task)}</strong><small>{minutes(task.minutes)}</small></span>
                <span className="rd-task-status">{task.status === "done" && <Check size={15} aria-hidden="true" />}{statusLabels[task.status]}</span>
              </li>)}
            </ul>}
            {planLink && !plan?.hasPlan && <div className="rd-plan-entry">
              <span className="rd-task-icon"><CalendarDays size={18} aria-hidden="true" /></span>
              <span className="rd-task-copy"><strong>{c.plan}</strong><small>{c.reviewPlan}</small></span>
              <Button component={Link} to="/app/plan" aria-label={c.plan} className="rd-link">{c.view}<Arrow size={16} aria-hidden="true" /></Button>
            </div>}
          </>}
      </Paper>
      <Paper component="section" aria-labelledby="rd-streak-title" variant="outlined" className="rd-streak">
        <h2 id="rd-streak-title"><Flame weight="duotone" aria-hidden="true" />{c.streak}</h2>
        {data?.streak
          ? <>
              <div className="rd-streak-count">
                <span className="rd-flame-tile"><Flame aria-hidden="true" /></span>
                <strong>{digits(data.streak.current)} <small>{days(data.streak.current)}</small></strong>
              </div>
              {data.streak.activeToday && <p className="rd-streak-hint">{c.studiedToday}</p>}
              {data.streak.current === 0 && <p className="rd-streak-hint">{c.startStreak}</p>}
              {data.streak.best > 0 && <div className="rd-record"><span>{c.recordLabel}</span><strong>{digits(data.streak.best)} {days(data.streak.best)}</strong></div>}
            </>
          : loading ? <Skeleton width={62} /> : <span>{c.unavailable}</span>}
      </Paper>
      <Paper component="section" aria-labelledby="rd-progress-title" variant="outlined" className="rd-progress">
        <h2 id="rd-progress-title"><TrendingUp aria-hidden="true" />{c.progress}</h2>
        {week ? <>
          {week.length > 0 && <ol className="rd-week" aria-label={c.progress}>
            {week.map(({ date, activities }) => {
              const label = weekday.format(new Date(date + "T12:00:00Z"));
              return <li key={date} data-active={activities.length > 0} aria-current={date === data?.week.today ? "date" : undefined}>
                <span className="rd-week-dot" aria-hidden="true">{activities.length > 0 ? <Check size={15} /> : "·"}</span>
                <span aria-hidden="true">{label.slice(0, locale === "fa" ? 1 : 2)}</span>
                <span className="bd-sr">{label}: {digits(activities.length)} {c.activities}</span>
              </li>;
            })}
          </ol>}
          <dl>
          <div><dt>{c.activeDays}</dt><dd>{digits(activeDays ?? 0)}</dd></div>
          <div><dt>{c.activities}</dt><dd>{digits(completed ?? 0)}</dd></div>
        </dl></> : loading ? <Skeleton width="75%" /> : <span>{c.unavailable}</span>}
      </Paper>
    </div>
  );
}
