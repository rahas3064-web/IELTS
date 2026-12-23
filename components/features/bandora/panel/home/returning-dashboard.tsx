import { Alert, Box, Button, LinearProgress, Paper, Skeleton, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { ArrowUpLeft, ArrowUpRight, CalendarDays, Check, Clock3, Flame, Target } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { geometry } from "@/src/design-system/tokens";
import { dashboardLayout } from "./dashboard-layout";
import { useT } from "@/src/i18n";
import type { FrameData } from "../shell/frame-context";
import { WeekCalendar } from "./week-calendar";
import { practiceRoute } from "../plan/saved-plan-dashboard";
import "./returning-dashboard.css";

const copy = {
  fa: {
    today: "برنامهٔ امروز", progress: "پیشرفت من", practice: "رفتن به تمرین‌ها", plan: "برنامهٔ مطالعه",
    pending: "در انتظار انجام", done: "انجام شده", skipped: "رد شده", minutes: "دقیقه",
    complete: "فعالیت امروز را کامل کردی.", emptyDay: "برای امروز فعالیتی برنامه‌ریزی نشده.",
    noPlan: "هنوز برنامهٔ مطالعه‌ای برای این هفته ثبت نشده.", noPlanHint: "می‌توانی از تمرین‌های در دسترس شروع کنی.",
    error: "دریافت برنامهٔ امروز ممکن نشد.", retry: "تلاش دوباره", loading: "در حال دریافت برنامه",
    completed: "فعالیت انجام شده", remaining: "زمان باقی‌مانده", next: "قدم بعدی", continuePlan: "برنامهٔ امروزت را ادامه بده", skippedDay: "فعالیت‌های امروز دیگر در انتظار انجام نیستند.",
    goal: "نمرهٔ هدف", streak: "روز تداوم", xp: "امتیاز فعالیت", badges: "نشان کسب‌شده",
    viewResult: "مشاهدهٔ نتیجهٔ تعیین سطح", activity: "فعالیت و پیشرفت",
    missing: "هنوز اطلاعاتی برای نمایش نیست.", planHint: "برای شروع، مهارت مناسب را در مرکز تمرین انتخاب کن.",
    statsNote: "این آمار مربوط به فعالیت‌های مطالعه است، نه سطح آیلتس.",
  },
  en: {
    today: "Today's plan", progress: "My progress", practice: "Go to practice", plan: "Study plan",
    pending: "To do", done: "Completed", skipped: "Skipped", minutes: "min",
    complete: "You've completed today's activities.", emptyDay: "No activities are scheduled for today.",
    noPlan: "No study plan is saved for this week yet.", noPlanHint: "You can get started with available practice.",
    error: "We couldn't load today's plan.", retry: "Try again", loading: "Loading today's plan",
    completed: "activities completed", remaining: "Time remaining", next: "Next step", continuePlan: "Continue today's plan", skippedDay: "No activities are pending today.",
    goal: "Target band", streak: "day streak", xp: "Activity XP", badges: "badges earned",
    viewResult: "View placement result", activity: "Study activity",
    missing: "No activity data available yet.", planHint: "Choose the relevant skill in the practice centre.",
    statsNote: "These figures describe study activity, not IELTS proficiency.",
  },
} as const;

type Props = {
  data: FrameData | null;
  loading: boolean;
  failed: boolean;
  retry: () => void;
  targetBand?: number | null;
  assessed: boolean;
  lesson: ReactNode;
};

export function ReturningDashboard({ data, loading, failed, retry, targetBand, assessed, lesson }: Props) {
  const { locale, digits } = useT();
  const theme = useTheme();
  const c = copy[locale];
  const Arrow = locale === "fa" ? ArrowUpLeft : ArrowUpRight;
  const frame = failed ? null : data;
  const plan = frame?.planToday;
  const tasks = [...(plan?.tasks ?? [])].sort((a, b) => a.sort - b.sort);
  const pending = tasks.filter((task) => task.status === "pending");
  const remaining = pending.reduce((total, task) => total + task.minutes, 0);
  const total = plan?.total ?? 0;
  const done = plan?.done ?? 0;
  const percent = total > 0 ? Math.min(100, Math.max(0, done / total * 100)) : 0;
  const active = pending[0];
  const hasCompletedToday = total > 0 && done === total;
  const card = { p: { xs: 5, md: 7 }, borderRadius: geometry.radius.card + "px", minWidth: 0 };
  const button = { minHeight: geometry.mobileActionHeight };
  const taskStatus = { pending: c.pending, done: c.done, skipped: c.skipped };

  return (
    <Box className="rd-dashboard" sx={dashboardLayout}>
      <Box sx={{ display: "grid", gap: { xs: 4, md: 6 }, minWidth: 0 }}>
        <Paper component="section" aria-labelledby="rd-today-title" variant="outlined" sx={{ ...card, overflow: "hidden", p: 0 }}>
          <Box sx={{ p: { xs: 5, md: 7 }, bgcolor: "background.paper", display: "grid", gap: 4 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2, color: "text.secondary" }}>
              <CalendarDays size={20} aria-hidden="true" />
              <Typography id="rd-today-title" component="h2" variant="h4" color="text.primary">{c.today}</Typography>
            </Box>
            {failed ? <Alert severity="error" action={<Button onClick={retry} sx={button}>{c.retry}</Button>}>{c.error}</Alert> :
              loading && !frame ? <Box aria-label={c.loading} role="status"><Skeleton variant="rounded" height={72} /><Skeleton width="70%" /></Box> : (
                <>
                  {active ? (
                    <Box sx={{ display: "grid", gap: 2 }}>
                      <Typography variant="caption" color="text.secondary">{c.next}</Typography>
                      <Typography component="h3" variant="h2" sx={{ overflowWrap: "anywhere" }}>{c.continuePlan}</Typography>
                      <Typography color="text.secondary" variant="body2">{locale === "fa" ? active.titleFa : active.titleEn} · {digits(active.minutes)} {c.minutes}</Typography>
                    </Box>
                  ) : <Typography component="h3" variant="h2">{hasCompletedToday ? c.complete : plan?.hasPlan ? pending.length === 0 && total > 0 ? c.skippedDay : c.emptyDay : c.noPlan}</Typography>}
                  {total > 0 && (
                    <Box sx={{ display: "grid", gap: 2 }}>
                      <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
                        <Typography variant="body2"><bdi dir="ltr">{digits(done)} / {digits(total)}</bdi> {c.completed}</Typography>
                        {remaining > 0 && <Typography variant="body2" color="text.secondary">{c.remaining}: {digits(remaining)} {c.minutes}</Typography>}
                      </Box>
                      <LinearProgress variant="determinate" value={percent} aria-label={c.today} sx={{ height: 8, borderRadius: 2, bgcolor: "action.hover", "& .MuiLinearProgress-bar": { borderRadius: 2 } }} />
                    </Box>
                  )}
                  {!plan?.hasPlan && <Typography variant="body2" color="text.secondary">{c.noPlanHint}</Typography>}
                  <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
                    <Button component={Link} to={practiceRoute(active?.skill ?? null)} variant="contained" endIcon={<Arrow size={18} aria-hidden="true" />} sx={{ ...button, width: { xs: "100%", sm: "auto" } }} style={{ color: theme.palette.primary.contrastText }}>{c.practice}</Button>
                    <Button component={Link} to="/app/plan" variant="text" sx={button}>{c.plan}</Button>
                  </Box>
                </>
              )}
          </Box>
          {!!tasks.length && (
            <Box component="ul" sx={{ m: 0, p: { xs: 5, md: 7 }, pt: { xs: 3, md: 4 }, listStyle: "none", bgcolor: "background.default", borderTop: "1px solid", borderColor: "divider", display: "grid", gap: 2 }}>
              {tasks.map((task) => {
                const Icon = task.status === "done" ? Check : Clock3;
                return (
                  <Box component="li" key={task.id} aria-current={active?.id === task.id ? "true" : undefined} sx={{ display: "flex", alignItems: "center", gap: 3, p: 3, minWidth: 0, borderRadius: 2, border: "1px solid", borderColor: active?.id === task.id ? "primary.main" : "divider", bgcolor: "background.paper" }}>
                    <Box sx={{ color: task.status === "done" ? "primary.main" : "text.secondary", display: "flex", flexShrink: 0 }}><Icon size={20} aria-hidden="true" /></Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body1" sx={{ overflowWrap: "anywhere" }}>{locale === "fa" ? task.titleFa : task.titleEn}</Typography>
                      <Typography variant="caption" color="text.secondary">{digits(task.minutes)} {c.minutes}</Typography>
                    </Box>
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ textAlign: "end", flexShrink: 0 }}>{taskStatus[task.status]}</Typography>
                  </Box>
                );
              })}
            </Box>
          )}
        </Paper>
        {lesson}

      </Box>
      <Box sx={{ display: "grid", gap: { xs: 4, md: 6 }, minWidth: 0 }}>
        <Paper component="section" aria-labelledby="rd-goal-title" variant="outlined" sx={{ ...card, display: "grid", gap: 4 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <Target size={20} aria-hidden="true" />
            <Typography id="rd-goal-title" variant="h4" component="h2">{c.goal}</Typography>
          </Box>
          {targetBand != null ? <Typography component="p" variant="display" sx={{ fontVariantNumeric: "tabular-nums" }}><bdi>{digits(targetBand.toFixed(1))}</bdi></Typography> : <Typography color="text.secondary">{c.missing}</Typography>}
          {assessed && <Button component={Link} to="/app/placement/result" variant="outlined" endIcon={<Arrow size={16} aria-hidden="true" />} sx={{ ...button, justifySelf: "start" }}>{c.viewResult}</Button>}
        </Paper>
        <Paper component="section" aria-labelledby="rd-activity-title" variant="outlined" sx={{ ...card, display: "grid", gap: 4 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
            <Flame size={20} aria-hidden="true" />
            <Typography id="rd-activity-title" component="h2" variant="h4">{c.activity}</Typography>
          </Box>
          {frame ? (
            <Box component="dl" sx={{ display: "grid", gap: 3, m: 0, "& > div": { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 3, borderBottom: "1px solid", borderColor: "divider", pb: 3 }, "& dd": { m: 0, fontVariantNumeric: "tabular-nums", fontWeight: 700 } }}>
              {frame.streak != null && <Box><Typography component="dt" color="text.secondary">{c.streak}</Typography><Typography component="dd"><bdi>{digits(frame.streak.current)}</bdi></Typography></Box>}
              {frame.xp != null && <Box><Typography component="dt" color="text.secondary">{c.xp}</Typography><Typography component="dd"><bdi dir="ltr">{digits(frame.xp.total)} XP</bdi></Typography></Box>}
              {frame.badges != null && <Box><Typography component="dt" color="text.secondary">{c.badges}</Typography><Typography component="dd"><bdi>{digits(frame.badges.length)}</bdi></Typography></Box>}
            </Box>
          ) : loading ? <Skeleton height={64} /> : <Typography color="text.secondary">{c.missing}</Typography>}
          <Typography variant="caption" color="text.secondary">{c.statsNote}</Typography>
          <Button component={Link} to="/app/progress" variant="text" endIcon={<Arrow size={16} aria-hidden="true" />} sx={{ ...button, justifySelf: "start" }}>{c.progress}</Button>
        </Paper>
        {frame?.week?.days.length ? <Box className="rd-calendar"><WeekCalendar week={frame.week} /></Box> : null}
      </Box>
    </Box>
  );
}
