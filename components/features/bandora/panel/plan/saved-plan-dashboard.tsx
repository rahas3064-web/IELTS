import { Box, Button, LinearProgress, Paper, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { ArrowUpLeft, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, Circle, CalendarCheck, Target, ListOrdered, History } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useT } from "@/src/i18n";
import { geometry } from "@/src/design-system/tokens";
import { BandoraThemeProvider } from "@/src/design-system/provider";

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
    title: "برنامهٔ روزانه", intro: "مسیر ثبت‌شدهٔ مطالعه، از هدف تا فعالیت‌هایی که می‌توانی انجام دهی.",
    today: "امروز", daily: "فعالیت‌های این روز", next: "قدم بعدی", upcoming: "روزهای برنامه",
    done: "انجام شده", pending: "در انتظار انجام", skipped: "رد شده", overdue: "انجام نشده از روز قبل",
    completed: "فعالیت انجام شده", remaining: "زمان باقی‌مانده", min: "دقیقه",
    none: "برای این روز فعالیتی ثبت نشده.", finished: "فعالیت‌های برنامهٔ این روز انجام شده‌اند.",
    noDue: "فعالیت در انتظار انجام نیست.", practice: "رفتن به تمرین", mock: "آزمون آزمایشی", placement: "تعیین سطح",
    planNote: "تمرین ثبت‌شدهٔ منطبق، فعالیت برنامه را به‌طور خودکار تکمیل می‌کند. این پیشرفت بیانگر آمادگی برای آیلتس نیست.",
    targetBand: "نمرهٔ هدف", preferredTime: "زمان مطالعهٔ روزانهٔ ثبت‌شده", totalTime: "زمان برنامه‌ریزی‌شده", notSet: "ثبت نشده",
    purpose: "هدف آموزشی", reason: "دلیل پیشنهاد", reasonMissing: "دلیل اختصاصی برای این پیشنهادها ثبت نشده؛ هدف‌های آموزشی عمومی‌اند، نه تشخیص نقاط ضعف.",
    priority: "ترتیب مهارت‌ها در برنامه", priorityNote: "بر اساس ترتیب فعالیت‌های ثبت‌شده، نه رتبه‌بندی سطح زبان.", past: "فعالیت‌های عقب‌افتاده",
    viewDay: "مشاهدهٔ روز", review: "مرور فعالیت انجام‌شده", completedAt: "زمان تکمیل", raw: "پاسخ درست از کل سؤال‌ها", noReceipt: "نتیجهٔ جزئی تمرین برای این فعالیت ثبت نشده.",
    again: "تمرین دوباره", wholeProgress: "پیشرفت کل برنامه", selectedTime: "زمان پیشنهادی این روز", upcomingTime: "زمان تمرین",
  },
  en: {
    title: "Daily study schedule", intro: "Your saved study plan, from goals to actionable study activities.",
    today: "Today", daily: "Activities for this day", next: "Next step", upcoming: "Schedule",
    done: "Completed", pending: "To do", skipped: "Skipped", overdue: "Past due",
    completed: "activities completed", remaining: "Time remaining", min: "min",
    none: "No activities are scheduled for this day.", finished: "You've completed the activities for this day.",
    noDue: "No activities are pending.", practice: "Open practice", mock: "Mock test", placement: "Placement",
    planNote: "A matching recorded practice completes its study activity automatically. Activity completion does not measure IELTS readiness.",
    targetBand: "Target band", preferredTime: "Saved daily study time", totalTime: "Scheduled study time", notSet: "Not set",
    purpose: "Learning objective", reason: "Why this is suggested", reasonMissing: "No individual rationale is recorded; learning objectives are general, not a diagnosis of weaknesses.",
    priority: "Skill order in the plan", priorityNote: "Based on the saved activity order, not a ranking of proficiency.", past: "Past-due activities",
    viewDay: "View day", review: "Review completion", completedAt: "Completed at", raw: "Correct answers out of total questions", noReceipt: "No detailed practice result is saved for this activity.",
    again: "Practise again", wholeProgress: "Plan progress", selectedTime: "Planned time for this day", upcomingTime: "Practice time",
  },
} as const;

const purposes = {
  fa: {
    listening: "تمرین درک اطلاعات کلیدی و جزئیات شنیداری.", reading: "تمرین پیدا کردن نکات اصلی و شواهد در متن.",
    writing: "تمرین سازمان‌دهی ایده‌ها و نوشتن پاسخ منسجم.", speaking: "تمرین بیان روشن و روان پاسخ شفاهی.",
    mock: "تمرین مدیریت زمان و آشنایی با ساختار آزمون.", placement: "بررسی مهارت‌ها برای انتخاب قدم بعدی مطالعه.",
  },
  en: {
    listening: "Practise identifying key information and listening details.", reading: "Practise finding main ideas and evidence in a text.",
    writing: "Practise organising ideas and writing a coherent response.", speaking: "Practise giving a clear, fluent spoken response.",
    mock: "Practise time management and the exam format.", placement: "Review skills to inform the next study step.",
  },
} as const;

export function practiceRoute(skill: PlanActivity["skill"]) {
  return skill ? "/app/practice?skill=" + encodeURIComponent(skill) : "/app/practice";
}

function activityHref(activity: PlanActivity) {
  if (activity.kind === "mock") return "/app/mock";
  if (activity.kind === "placement") return "/app/placement/intro";
  return activity.skill ? practiceRoute(activity.skill) : null;
}

function PlanContent({ today, tasks, targetBand, dailyMinutes }: Props) {
  const { locale, digits, t } = useT();
  const c = copy[locale];
  const theme = useTheme();
  const Arrow = locale === "fa" ? ArrowUpLeft : ArrowUpRight;
  const [selected, setSelected] = useState(today);
  const dayKeys = [...new Set([today, ...tasks.map((task) => task.day)])].sort();
  const date = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", { timeZone: "Asia/Tehran", weekday: "short", day: "numeric", month: "short" });
  const timestamp = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", { timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short" });
  const label = (day: string) => date.format(new Date(day + "T12:00:00+03:30"));
  const countable = (entries: PlanActivity[]) => entries.filter((entry) => entry.status !== "skipped");
  const sumMinutes = (entries: PlanActivity[]) => countable(entries).reduce((sum, task) => sum + task.minutes, 0);
  const daily = tasks.filter((task) => task.day === selected).sort((a, b) => Number(a.status !== "pending") - Number(b.status !== "pending") || a.sort - b.sort);
  const total = countable(daily).length;
  const done = daily.filter((task) => task.status === "done").length;
  const remaining = daily.filter((task) => task.status === "pending").reduce((sum, task) => sum + task.minutes, 0);
  const next = daily.find((task) => task.day <= today && task.status === "pending" && activityHref(task));
  const allTotal = countable(tasks).length;
  const allDone = tasks.filter((task) => task.status === "done").length;
  const pastDue = tasks.filter((task) => task.day < today && task.status === "pending").sort((a, b) => a.day.localeCompare(b.day) || a.sort - b.sort);
  const skillOrder = [...new Set(countable([...tasks].sort((a, b) => a.day.localeCompare(b.day) || a.sort - b.sort)).map((task) => task.skill).filter((skill): skill is NonNullable<PlanActivity["skill"]> => skill != null))];
  const card = { p: { xs: 5, md: 7 }, borderRadius: geometry.radius.card + "px", minWidth: 0 };
  const button = { minHeight: geometry.mobileActionHeight };
  const taskTitle = (task: PlanActivity) => locale === "fa" ? task.titleFa : task.titleEn;
  const actionLabel = (task: PlanActivity) => {
    if (task.kind === "mock") return c.mock;
    if (task.kind === "placement") return c.placement;
    return locale === "fa" ? "رفتن به تمرین " + t("placement.skill." + task.skill) :
      "Open " + ({ listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" }[task.skill ?? "reading"]) + " practice";
  };
  const purpose = (task: PlanActivity) => task.kind === "mock" || task.kind === "placement" ? purposes[locale][task.kind] : task.skill ? purposes[locale][task.skill] : null;
  const why = (task: PlanActivity) => locale === "fa" ? task.whyFa : task.whyEn;
  const mins = (value: number) => digits(value) + " " + c.min;
  const hasSavedReason = tasks.some((task) => Boolean(why(task)));

  return (
    <Box className="rd-study-plan" sx={{ mx: "auto", maxWidth: 1120, display: "grid", gap: { xs: 4, md: 6 }, minWidth: 0 }}>
      <Box component="header" sx={{ px: { xs: 1, md: 3 }, display: "grid", gap: 2 }}>
        <Typography component="h2" variant="h1">{c.title}</Typography>
        <Typography color="text.secondary">{c.intro}</Typography>
      </Box>
      <Paper component="section" aria-label={locale === "fa" ? "خلاصهٔ هدف و زمان مطالعه" : "Study goals and schedule"} variant="outlined" sx={{ ...card, p: { xs: 4, md: 6 }, display: "grid", gap: 4, gridTemplateColumns: { xs: "repeat(2,minmax(0,1fr))", sm: "repeat(3,minmax(0,1fr))" } }}>
        {[
          { label: c.targetBand, value: targetBand == null ? c.notSet : digits(targetBand.toFixed(1)), Icon: Target },
          { label: c.preferredTime, value: dailyMinutes == null ? c.notSet : mins(dailyMinutes), Icon: Clock3 },
          { label: c.totalTime, value: mins(sumMinutes(tasks)), Icon: CalendarDays },
        ].map(({ label: metricLabel, value, Icon }, index) => (
          <Box key={metricLabel} sx={{ display: "grid", gap: 2, minWidth: 0, gridColumn: { xs: index === 2 ? "1 / -1" : "auto", sm: "auto" }, borderInlineStart: { xs: index === 1 ? "1px solid" : 0, sm: index ? "1px solid" : 0 }, borderTop: { xs: index === 2 ? "1px solid" : 0, sm: 0 }, borderColor: "divider", pt: { xs: index === 2 ? 3 : 0, sm: 0 }, pl: { xs: index === 1 ? 3 : 0, sm: index ? 4 : 0 } }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: "flex", gap: 2, alignItems: "center" }}><Icon size={18} aria-hidden="true" />{metricLabel}</Typography>
            <Typography variant="h2" component="p"><bdi>{value}</bdi></Typography>
          </Box>
        ))}
      </Paper>
      <Box sx={{ display: "grid", gap: { xs: 4, md: 6 }, gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "minmax(0,1.55fr) minmax(0,1fr)" }, alignItems: "start" }}>
        <Paper component="section" aria-labelledby="rd-plan-day" variant="outlined" sx={{ ...card, display: "grid", gap: 4 }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
            <Typography id="rd-plan-day" component="h3" variant="h3">{selected === today ? c.today : c.daily}</Typography>
            <Typography color="text.secondary" variant="body2">{label(selected)}</Typography>
          </Box>
          {!!total && (
            <Box sx={{ display: "grid", gap: 2 }}>
              <Typography variant="h2" component="p"><bdi dir="ltr">{digits(done)} / {digits(total)}</bdi> <Typography component="span" color="text.secondary" variant="body2">{c.completed}</Typography></Typography>
              <LinearProgress variant="determinate" value={done / total * 100} aria-label={c.daily} sx={{ height: 8, borderRadius: 2 }} />
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 2 }}>
                <Typography variant="body2" color="text.secondary">{c.selectedTime}: {mins(sumMinutes(daily))}</Typography>
                {remaining > 0 && <Typography variant="body2" color="text.secondary">{c.remaining}: {mins(remaining)}</Typography>}
                {dailyMinutes != null && dailyMinutes > 0 && sumMinutes(daily) > dailyMinutes && <Typography variant="caption" color="text.secondary">{locale === "fa" ? "زمان برنامهٔ این روز " + mins(sumMinutes(daily) - dailyMinutes) + " بیشتر از زمان روزانهٔ ثبت‌شده است." : "This day is scheduled for " + mins(sumMinutes(daily) - dailyMinutes) + " more than your saved daily study time."}</Typography>}
              </Box>
            </Box>
          )}
          {daily.length === 0 && <Typography color="text.secondary">{c.none}</Typography>}
          {daily.length > 0 && remaining === 0 && <Typography color="text.secondary">{total > 0 && done === total ? c.finished : c.noDue}</Typography>}
          {daily.length > 0 && (
            <Box component="ol" sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 3 }}>
              {daily.map((task) => {
                const Icon = task.status === "done" ? CheckCircle2 : task.status === "skipped" ? Circle : Clock3;
                const state = task.status === "done" ? c.done : task.status === "skipped" ? c.skipped : task.day < today ? c.overdue : c.pending;
                const active = next?.id === task.id;
                return (
                  <Box component="li" key={task.id} sx={{ display: "grid", gridTemplateColumns: "auto minmax(0,1fr)", alignItems: "start", gap: 3, p: { xs: 3, md: 4 }, borderRadius: 2, border: "1px solid", borderColor: active ? "primary.main" : "divider", bgcolor: "background.paper" }}>
                    <Box sx={{ display: "flex", color: task.status === "done" ? "success.main" : "text.secondary", pt: 1 }}><Icon size={22} aria-hidden="true" /></Box>
                    <Box sx={{ minWidth: 0, display: "grid", gap: 2 }}>
                      <Typography variant="body1" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{taskTitle(task)}</Typography>
                      <Typography variant="body2" color="text.secondary">{mins(task.minutes)} · {state}</Typography>
                      {purpose(task) && <Box sx={{ borderTop: "1px solid", borderColor: "divider", pt: 2 }}><Typography variant="caption" color="text.secondary">{c.purpose}</Typography><Typography variant="body2">{purpose(task)}</Typography></Box>}
                      {why(task) && <Box><Typography variant="caption" color="text.secondary">{c.reason}</Typography><Typography variant="body2">{why(task)}</Typography></Box>}
                    </Box>
                    {task.status === "pending" && task.day <= today && activityHref(task) && (
                      <Button component={Link} to={activityHref(task)!} variant={active ? "contained" : "text"} style={active ? { color: theme.palette.primary.contrastText, textDecoration: "none" } : { textDecoration: "none" }} sx={{ ...button, justifySelf: "start", gridColumn: "2", textAlign: "start" }} endIcon={<Arrow size={16} aria-hidden="true" />}>{actionLabel(task)}</Button>
                    )}
                    {task.status === "done" && (
                      <Box component="details" sx={{ gridColumn: "2", borderTop: "1px solid", borderColor: "divider", "& summary": { cursor: "pointer", minHeight: 44, display: "list-item", py: 3, fontWeight: 600, color: "primary.main" } }}>
                        <summary>{c.review}</summary>
                        <Box sx={{ display: "grid", gap: 2, pb: 2 }}>
                          {task.completedAt && <Typography color="text.secondary" variant="body2">{c.completedAt}: {timestamp.format(new Date(task.completedAt))}</Typography>}
                          {task.practiceResult?.rawScore != null && task.practiceResult?.maxScore != null ? <Typography variant="body2"><bdi dir="ltr">{digits(task.practiceResult.rawScore)} / {digits(task.practiceResult.maxScore)}</bdi> {c.raw}</Typography> :
                            <Typography color="text.secondary" variant="body2">{c.noReceipt}</Typography>}
                          {task.skill && <Button component={Link} to={practiceRoute(task.skill)} variant="outlined" style={{ textDecoration: "none" }} sx={{ ...button, justifySelf: "start" }}>{c.again}</Button>}
                        </Box>
                      </Box>
                    )}
                  </Box>
                );
              })}
            </Box>
          )}
          <Typography variant="caption" color="text.secondary">{c.planNote}</Typography>
        </Paper>
        <Box sx={{ display: "grid", gap: 4, minWidth: 0 }}>
          {pastDue.length > 0 && (
            <Paper component="section" aria-labelledby="rd-plan-overdue" variant="outlined" sx={{ ...card, display: "grid", gap: 3, borderInlineStart: "3px solid", borderInlineStartColor: "warning.main" }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}><History size={20} aria-hidden="true" /><Typography id="rd-plan-overdue" component="h3" variant="h4">{c.past}</Typography><Typography color="text.secondary" variant="body2"><bdi>{digits(pastDue.length)}</bdi></Typography></Box>
              {pastDue.map((task) => <Button key={task.id} variant="text" onClick={() => setSelected(task.day)} style={{ textDecoration: "none" }} sx={{ ...button, display: "grid", justifyContent: "start", textAlign: "start", gap: 1, border: "1px solid", borderColor: "divider" }}><Box component="span">{taskTitle(task)}</Box><Typography component="span" variant="caption" color="text.secondary">{label(task.day)} · {mins(task.minutes)}</Typography></Button>)}
            </Paper>
          )}
          <Paper component="section" aria-labelledby="rd-plan-schedule" variant="outlined" sx={{ ...card, display: "grid", gap: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <CalendarDays size={20} aria-hidden="true" />
              <Typography id="rd-plan-schedule" component="h3" variant="h4">{c.upcoming}</Typography>
            </Box>
            <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 2 }}>
              {dayKeys.map((day) => {
                const entries = countable(tasks.filter((task) => task.day === day));
                const complete = entries.filter((task) => task.status === "done").length;
                return (
                  <Box component="li" key={day}>
                    <Button fullWidth onClick={() => setSelected(day)} aria-pressed={selected === day} aria-label={label(day)} style={{ borderColor: selected === day ? theme.palette.primary.main : theme.palette.divider, textDecoration: "none" }} variant={selected === day ? "outlined" : "text"} sx={{ ...button, justifyContent: "space-between", borderColor: selected === day ? "primary.main" : "divider", border: "1px solid", textAlign: "start", gap: 2 }}>
                      <Box component="span" sx={{ display: "grid", gap: 1 }}><span>{day === today ? c.today + " · " : ""}{label(day)}</span><Typography component="span" variant="caption" color="text.secondary">{mins(sumMinutes(entries))}</Typography></Box>
                      <Box component="span" sx={{ display: "inline-flex", alignItems: "center", flexShrink: 0, gap: 1 }}>{entries.length > 0 && complete === entries.length && <CheckCircle2 size={16} aria-hidden="true" />}<bdi dir="ltr">{digits(complete)} / {digits(entries.length)}</bdi></Box>
                    </Button>
                  </Box>
                );
              })}
            </Box>
          </Paper>
          {!!skillOrder.length && (
            <Paper component="section" aria-labelledby="rd-plan-priority" variant="outlined" sx={{ ...card, display: "grid", gap: 3 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}><ListOrdered size={20} aria-hidden="true" /><Typography id="rd-plan-priority" component="h3" variant="h4">{c.priority}</Typography></Box>
              <Box component="ol" sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 2 }}>
                {skillOrder.map((skill, i) => <Box component="li" key={skill} sx={{ display: "flex", justifyContent: "space-between", gap: 2, alignItems: "center", borderBottom: "1px solid", borderColor: "divider", pb: 2 }}><Typography variant="body2"><bdi>{digits(i + 1)}</bdi>. {t("placement.skill." + skill)}</Typography><Typography color="text.secondary" variant="body2">{mins(sumMinutes(tasks.filter((task) => task.skill === skill)))}</Typography></Box>)}
              </Box>
              <Typography color="text.secondary" variant="caption">{c.priorityNote}</Typography>
              {!hasSavedReason && <Typography color="text.secondary" variant="caption">{c.reasonMissing}</Typography>}
            </Paper>
          )}
          <Paper component="section" variant="outlined" sx={{ ...card, display: "grid", gap: 3 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}><CalendarCheck size={20} aria-hidden="true" /><Typography component="h3" variant="h4">{c.wholeProgress}</Typography></Box>
            <Typography variant="h2" component="p"><bdi dir="ltr">{digits(allDone)} / {digits(allTotal)}</bdi></Typography>
            <Typography variant="body2" color="text.secondary">{c.completed}</Typography>
          </Paper>
        </Box>
      </Box>
    </Box>
  );
}

export function SavedPlanDashboard(props: Props) {
  return <BandoraThemeProvider><PlanContent {...props} /></BandoraThemeProvider>;
}
