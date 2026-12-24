import { Button, LinearProgress, Paper, Typography } from "@mui/material";
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Clock3, History, ListChecks } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useT } from "@/src/i18n";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import "./saved-plan-dashboard.css";

export type PlanActivity = {
  id: string;
  day: string;
  titleFa: string;
  titleEn: string;
  skill: "listening" | "reading" | "writing" | "speaking" | null;
  minutes: number;
  status: "pending" | "done" | "skipped";
  sort: number;
  kind: "review" | "skill_set" | "exam_part" | "mock" | "placement";
  whyFa?: string | null;
  whyEn?: string | null;
  completedAt?: string | null;
  practiceResult?: { status: string; rawScore: number | null; maxScore: number | null } | null;
};

type Props = { today: string; tasks: PlanActivity[]; targetBand?: number | null; dailyMinutes?: number | null };

const copy = {
  fa: {
    today: "امروز", next: "قدم بعدی", upcoming: "روزهای آینده", overdue: "فعالیت‌های عقب‌افتاده", plan: "هدف و پیشرفت برنامه",
    todayTasks: "فعالیت‌های امروز", otherToday: "سایر فعالیت‌های امروز", dayTasks: "فعالیت‌های این روز",
    done: "انجام شده", pending: "در انتظار انجام", skipped: "رد شده", min: "دقیقه",
    noTasks: "امروز فعالیتی نداری", finished: "برنامهٔ امروز کامل شد", noDue: "فعالیتی برای شروع نداری",
    viewNext: "دیدن برنامهٔ روز بعد", practice: "رفتن به تمرین‌ها", mock: "رفتن به آزمون آزمایشی", placement: "شروع تعیین سطح",
    target: "نمرهٔ هدف", preferred: "زمان مطالعهٔ روزانه", all: "پیشرفت کل برنامه",
    receipt: "مرور فعالیت انجام‌شده", completedAt: "زمان تکمیل", raw: "پاسخ درست از کل سؤال‌ها", again: "تمرین دوباره",
    progress: "پیشرفت امروز", minutesLeft: "باقی‌مانده", completed: "فعالیت انجام شده",
  },
  en: {
    today: "Today", next: "Next step", upcoming: "Upcoming days", overdue: "Past-due activities", plan: "Plan goals and progress",
    todayTasks: "Today's activities", otherToday: "Other activities today", dayTasks: "Activities for this day",
    done: "Completed", pending: "To do", skipped: "Skipped", min: "min",
    noTasks: "Nothing scheduled today", finished: "Today's plan is complete", noDue: "Nothing to start today",
    viewNext: "View the next study day", practice: "Go to practice", mock: "Open mock test", placement: "Start placement",
    target: "Target band", preferred: "Daily study time", all: "Overall plan progress",
    receipt: "Review completion", completedAt: "Completed at", raw: "Correct answers out of total questions", again: "Practise again",
    progress: "Today's progress", minutesLeft: "remaining", completed: "activities completed",
  },
} as const;

export function practiceRoute(skill: PlanActivity["skill"]) {
  return skill ? "/app/practice?skill=" + encodeURIComponent(skill) : "/app/practice";
}

export function activityHref(activity: Pick<PlanActivity, "skill"> & Partial<Pick<PlanActivity, "kind">>) {
  if (activity.kind === "mock") return "/app/mock";
  if (activity.kind === "placement") return "/app/placement/intro";
  return activity.skill ? practiceRoute(activity.skill) : null;
}

function PlanContent({ today, tasks, targetBand, dailyMinutes }: Props) {
  const { locale, digits, t } = useT();
  const isFa = locale === "fa";
  const c = copy[locale];
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const [selected, setSelected] = useState<string | null>(null);
  const schedule = useRef<HTMLDetailsElement>(null);
  const dayHeading = useRef<HTMLHeadingElement>(null);
  const dayFormat = new Intl.DateTimeFormat(isFa ? "fa-IR-u-ca-persian" : "en-GB", { timeZone: "Asia/Tehran", weekday: "short", day: "numeric", month: "short" });
  const timestamp = new Intl.DateTimeFormat(isFa ? "fa-IR-u-ca-persian" : "en-GB", { timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short" });
  const dateLabel = (day: string) => dayFormat.format(new Date(day + "T12:00:00+03:30"));
  const sorted = [...tasks].sort((a, b) => a.day.localeCompare(b.day) || Number(a.status !== "pending") - Number(b.status !== "pending") || a.sort - b.sort);
  const todays = sorted.filter((task) => task.day === today);
  const pending = todays.filter((task) => task.status === "pending");
  const next = pending.find((task) => activityHref(task));
  const todayRows = todays.filter((task) => task.id !== next?.id);
  const done = todays.filter((task) => task.status === "done").length;
  const total = done + pending.length;
  const minutes = pending.reduce((sum, task) => sum + task.minutes, 0);
  const upcoming = [...new Set(sorted.filter((task) => task.day > today && task.status !== "skipped").map((task) => task.day))];
  const overdue = sorted.filter((task) => task.day < today && task.status === "pending");
  const allDone = sorted.filter((task) => task.status === "done").length;
  const allTotal = sorted.filter((task) => task.status !== "skipped").length;
  const titleOf = (task: PlanActivity) => isFa ? task.titleFa : task.titleEn;
  const whyOf = (task: PlanActivity) => isFa ? task.whyFa : task.whyEn;
  const mins = (value: number) => `${digits(value)} ${c.min}`;
  const count = (finished: number, planned: number) => isFa
    ? `${digits(finished)} از ${digits(planned)} ${c.completed}` : `${digits(finished)} of ${digits(planned)} ${c.completed}`;
  const actionLabel = (task: PlanActivity) => task.kind === "mock" ? c.mock : task.kind === "placement" ? c.placement :
    isFa ? `رفتن به تمرین ${t("placement.skill." + task.skill)}` : `Open ${t("placement.skill." + task.skill)} practice`;

  function selectDay(day: string) {
    setSelected(day);
    if (schedule.current) schedule.current.open = true;
    requestAnimationFrame(() => dayHeading.current?.focus());
  }

  function renderTasks(entries: PlanActivity[], showDate = false) {
    return <ol className="sp-tasks">{entries.map((task) => {
      const completed = task.status === "done";
      const destination = task.status === "pending" && task.day <= today ? activityHref(task) : null;
      const Icon = completed ? CheckCircle2 : Clock3;
      return <li key={task.id} data-status={task.status}>
        <Icon size={20} aria-hidden="true" />
        <div className="sp-task-body">
          <strong>{titleOf(task)}</strong>
          <span className="sp-meta">{[showDate ? dateLabel(task.day) : null,
            task.skill ? t("placement.skill." + task.skill) : null, mins(task.minutes), c[task.status]].filter(Boolean).join(" · ")}</span>
          {whyOf(task) && <p className="sp-meta">{whyOf(task)}</p>}
          {destination && <Button component={Link} to={destination} className="sp-secondary" endIcon={<Arrow size={16} aria-hidden="true" />}>{actionLabel(task)}</Button>}
          {completed && (task.completedAt || task.practiceResult?.rawScore != null || task.skill) && (
            <details className="sp-receipt">
              <summary>{c.receipt}</summary>
              {task.completedAt && <p>{c.completedAt} · {timestamp.format(new Date(task.completedAt))}</p>}
              {task.practiceResult?.rawScore != null && task.practiceResult?.maxScore != null &&
                <p><bdi dir="ltr">{digits(task.practiceResult.rawScore)} / {digits(task.practiceResult.maxScore)}</bdi> {c.raw}</p>}
              {task.skill && <Button component={Link} to={practiceRoute(task.skill)} className="sp-secondary">{c.again}</Button>}
            </details>
          )}
        </div>
      </li>;
    })}</ol>;
  }

  return <div className="sp-page">
    <Paper component="section" variant="outlined" aria-labelledby="sp-today" className="sp-hero">
      <div className="sp-hero-main">
        <div className="sp-date"><CalendarDays size={18} aria-hidden="true" />{c.today} · {dateLabel(today)}</div>
        {next && <span className="sp-next-label">{c.next}</span>}
        <Typography id="sp-today" component="h2" variant="h3">
          {next ? titleOf(next) : total && done === total ? c.finished : todays.length ? c.noDue : c.noTasks}
        </Typography>
        {next && <div className="sp-hero-meta"><Clock3 size={17} aria-hidden="true" />{mins(next.minutes)}
          {next.skill && <> · {t("placement.skill." + next.skill)}</>}
        </div>}
        {next && whyOf(next) && <p className="sp-why">{whyOf(next)}</p>}
        {next ? <Button component={Link} to={activityHref(next)!} variant="contained" className="sp-primary" endIcon={<Arrow size={18} aria-hidden="true" />}>{actionLabel(next)}</Button>
          : upcoming.length ? <Button variant="contained" className="sp-primary" onClick={() => selectDay(upcoming[0])} endIcon={<Arrow size={18} aria-hidden="true" />}>{c.viewNext}</Button>
            : <Button component={Link} to="/app/practice" variant="contained" className="sp-primary" endIcon={<Arrow size={18} aria-hidden="true" />}>{c.practice}</Button>}
      </div>
      <div className="sp-hero-progress" aria-label={c.progress}>
        <strong>{count(done, total)}</strong>
        {total > 0 && <LinearProgress variant="determinate" value={done / total * 100} aria-label={c.progress} />}
        <span>{mins(minutes)} {c.minutesLeft}</span>
      </div>
    </Paper>
    <div className="sp-body">
      {todayRows.length > 0 && <Paper component="section" variant="outlined" className="sp-card" aria-labelledby="sp-tasks">
        <Typography component="h2" id="sp-tasks" variant="h4">{next ? c.otherToday : c.todayTasks}</Typography>
        {renderTasks(todayRows)}
      </Paper>}
      <div className="sp-disclosures">
        {upcoming.length > 0 && <Paper component="details" ref={schedule} variant="outlined" className="sp-card sp-disclosure">
          <summary><CalendarDays size={20} aria-hidden="true" />{c.upcoming}<span>{digits(upcoming.length)}</span></summary>
          <div className="sp-disclosure-body">
            <div className="sp-dates">{upcoming.map((day) => <Button key={day} variant={day === selected ? "outlined" : "text"}
              aria-pressed={day === selected} onClick={() => selectDay(day)}>{dateLabel(day)}</Button>)}</div>
            {selected && <div className="sp-selected">
              <Typography ref={dayHeading} tabIndex={-1} component="h3" variant="subtitle1">{c.dayTasks} · {dateLabel(selected)}</Typography>
              {renderTasks(sorted.filter((task) => task.day === selected))}
            </div>}
          </div>
        </Paper>}
        {overdue.length > 0 && <Paper component="details" variant="outlined" className="sp-card sp-disclosure">
          <summary><History size={20} aria-hidden="true" />{c.overdue}<span>{digits(overdue.length)}</span></summary>
          <div className="sp-disclosure-body">{renderTasks(overdue, true)}</div>
        </Paper>}
        {(allTotal > 0 || targetBand != null || dailyMinutes != null) && <Paper component="details" variant="outlined" className="sp-card sp-disclosure">
          <summary><ListChecks size={20} aria-hidden="true" />{c.plan}</summary>
          <dl className="sp-goals">
            {targetBand != null && <div><dt>{c.target}</dt><dd>{digits(targetBand.toFixed(1))}</dd></div>}
            {dailyMinutes != null && <div><dt>{c.preferred}</dt><dd>{mins(dailyMinutes)}</dd></div>}
            <div><dt>{c.all}</dt><dd>{count(allDone, allTotal)}</dd></div>
          </dl>
        </Paper>}
      </div>
    </div>
  </div>;
}

export function SavedPlanDashboard(props: Props) {
  return <BandoraThemeProvider><PlanContent {...props} /></BandoraThemeProvider>;
}

export function EmptyStudyPlan({ assessed }: { assessed: boolean }) {
  const { locale, t } = useT();
  const fa = locale === "fa";
  const date = new Intl.DateTimeFormat(fa ? "fa-IR-u-ca-persian" : "en-GB", {
    timeZone: "Asia/Tehran", weekday: "short", day: "numeric", month: "short",
  }).format(new Date());
  return <BandoraThemeProvider>
    <div className="sp-page">
      <Paper component="section" aria-labelledby="sp-empty" variant="outlined" className="sp-hero sp-hero-empty">
        <div className="sp-hero-main">
          <div className="sp-date"><CalendarDays size={18} aria-hidden="true" />{copy[locale].today} · {date}</div>
          <Typography component="h2" id="sp-empty" variant="h3">{t("plan.empty")}</Typography>
          <Button component={Link} to={assessed ? "/app/placement/result" : "/app/placement/intro"} variant="contained" className="sp-primary">
            {assessed ? fa ? "دیدن نتیجهٔ تعیین سطح" : "View placement results" : copy[locale].placement}
          </Button>
        </div>
      </Paper>
    </div>
  </BandoraThemeProvider>;
}
