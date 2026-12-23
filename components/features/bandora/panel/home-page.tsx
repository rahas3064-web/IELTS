import { Alert, Button, Paper, Skeleton, Typography } from "@mui/material";
import { ArrowUpLeft, ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/src/auth/auth-provider";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { useT } from "@/src/i18n";
import { ApiClientError, api } from "@/src/lib/api-client";
import { useFrame } from "./shell/frame-context";
import { ReturningDashboard } from "./home/returning-dashboard";
import { FirstVisitDashboard } from "./home/first-visit-dashboard";

const stationApi = "/api/path/stations/station.speaking.foundation.entry";

type Eligibility = {
  eligible: boolean;
  reason: string | null;
  resumeExecutionId: string | null;
  completedExecutionId: string | null;
  nextLesson: { available: boolean } | null;
  canContinueUnassessed: boolean;
  station: { title: Record<"fa" | "en", string>; durationMinutes: { min: number; max: number } } | null;
};

const copy = {
  fa: {
    title: "مسیر یادگیری آیلتس", description: "مسیر یادگیری و تمرین‌های در دسترس را اینجا ببین.",
    placement: "شروع تعیین سطح", practice: "رفتن به تمرین‌ها", path: "مسیر یادگیری", chapter: "اسپیکینگ · پایه",
    unavailable: "در حال حاضر درسی برای شروع در مسیرت در دسترس نیست.",
    locked: "برای باز شدن این درس، ابتدا پیش‌نیاز آن را کامل کن.",
    start: "شروع درس", resume: "ادامهٔ درس", completed: "کامل‌شده", receipt: "مرور درس",
    details: "جزئیات",
    skip: "شروع بدون تعیین سطح", skipNote: "برای این درس نیازی به آزمون نیست. با شروع درس، سطح زبانت مشخص نمی‌شود.",
    next: "قدم بعدی", available: "آمادهٔ شروع", learning: "در حال انجام",
    completedTitle: "درس را کامل کردی", nextMissing: "درس بعدی هنوز در دسترس نیست.",
    completedDescription: "برای مرور درس، ایستگاه آن را در مسیر یادگیری انتخاب کن.",
    plan: "برنامهٔ امروز", completedTasks: "فعالیت انجام شده", goal: "نمرهٔ هدف", results: "پیشرفت من",
    retry: "تلاش دوباره", error: "دریافت مسیر یادگیری ممکن نشد.", startError: "باز کردن درس ممکن نشد. دوباره تلاش کن.",
    planError: "دریافت برنامهٔ امروز ممکن نشد.", minutes: "دقیقه",
  },
  en: {
    title: "Your IELTS learning path", description: "Explore your learning path and available practice sets.",
    placement: "Start placement", practice: "Go to practice", path: "Learning path", chapter: "Speaking · Foundations",
    unavailable: "There are no lessons available on your path yet.",
    locked: "Complete the prerequisite to unlock this lesson.",
    start: "Start lesson", resume: "Resume lesson", completed: "Completed", receipt: "Review lesson",
    details: "Details",
    skip: "Start without placement", skipNote: "You can take this lesson without a placement test. It won’t assess your level.",
    next: "Next step", available: "Ready to start", learning: "In progress",
    completedTitle: "You finished the lesson", nextMissing: "The next lesson isn’t available yet.",
    completedDescription: "You can revisit your completed lesson from the learning path.",
    plan: "Today’s plan", completedTasks: "activities completed", goal: "Target band", results: "My progress",
    retry: "Try again", error: "We couldn’t load your learning path.", startError: "We couldn’t open the lesson. Try again.",
    planError: "We couldn’t load today’s plan.", minutes: "min",
  },
} as const;

function Dashboard() {
  const { locale, digits } = useT();
  const { me } = useAuth();
  const { data, loading: frameLoading, failed: frameFailed, refetch } = useFrame();
  const navigate = useNavigate();
  const c = copy[locale];
  const Arrow = locale === "fa" ? ArrowUpLeft : ArrowUpRight;
  const [status, setStatus] = useState<Eligibility | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(false);
  const [selected, setSelected] = useState(true);
  const startKey = useRef<string>(null);
  const userId = me?.user.id;
  const hasUser = Boolean(me);

  useEffect(() => {
    if (!hasUser) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    setStatus(null);
    void api.get<Eligibility>(stationApi + "/eligibility", { signal: controller.signal })
      .then(setStatus)
      .catch((cause) => {
        if (!controller.signal.aborted && !(cause instanceof ApiClientError && cause.status === 404)) setError(true);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt, hasUser, userId]);

  const station = status?.station;
  const complete = Boolean(status?.completedExecutionId && !status.resumeExecutionId);
  const active = Boolean(status?.resumeExecutionId);
  const canStart = Boolean(!complete && station && (status?.eligible || status?.canContinueUnassessed));
  const lessonAction = active ? c.resume : complete ? c.receipt : status?.canContinueUnassessed ? c.skip : c.start;
  const stationLabel = active ? c.learning : complete ? c.completed : c.available;

  async function openLesson() {
    const execution = status?.resumeExecutionId ?? status?.completedExecutionId;
    if (execution) {
      navigate("/app/lesson-executions/" + encodeURIComponent(execution));
      return;
    }
    if (!canStart || starting) return;
    startKey.current ??= crypto.randomUUID();
    setStarting(true);
    setStartError(false);
    try {
      const result = await api.post<{ lessonUrl: string }>(stationApi + "/start", {
        entryMode: status?.canContinueUnassessed ? "continue_unassessed" : "placement_result",
      }, { idempotencyKey: startKey.current });
      navigate(result.lessonUrl);
    } catch {
      setStartError(true);
    } finally {
      setStarting(false);
    }
  }

  const realLesson = station && (canStart || active || complete);
  const plan = !frameFailed ? data?.planToday : undefined;
  const goal = me?.profile?.targetBand;

  if (me && (me.access?.placementCompleted ?? me.placementCompleted) === false) {
    return <FirstVisitDashboard targetBand={goal} plan={plan} resumeId={status?.resumeExecutionId} completedId={status?.completedExecutionId} />;
  }

  const lesson = (
    <Paper component="section" aria-labelledby="rd-lesson-title" variant="outlined" sx={{ p: { xs: 5, md: 7 }, minWidth: 0, display: "grid", gap: 3 }}>
      <Typography id="rd-lesson-title" component="h2" variant="h4">{locale === "fa" ? "درس‌های در دسترس" : "Available learning activities"}</Typography>
      {loading ? <Skeleton variant="rounded" height={72} /> : error ? (
        <Alert severity="error" action={<Button onClick={() => setAttempt((n) => n + 1)} sx={{ minHeight: 44 }}>{c.retry}</Button>}>{c.error}</Alert>
      ) : realLesson ? (
        <>
          <Typography component="h3" variant="h3">{complete ? c.completedTitle : station.title[locale]}</Typography>
          {complete ? <Typography variant="body2" color="text.secondary">{status?.nextLesson?.available === false ? c.nextMissing : (locale === "fa" ? "می‌توانی درس کامل‌شده را مرور کنی." : "You can review your completed lesson.")}</Typography> :
            <Typography variant="body2" color="text.secondary">{stationLabel}</Typography>}
          <Button type="button" variant="text" sx={{ minHeight: 44, justifySelf: "start" }} aria-label={c.details + " · " + station.title[locale]} aria-expanded={selected} aria-controls="vr-station-details" onClick={() => setSelected(!selected)}>
            {c.details}{selected ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </Button>
          <div id="vr-station-details" hidden={!selected}>
            <Typography variant="body2" color="text.secondary">{c.chapter} · <bdi dir="ltr">{digits(station.durationMinutes.min)}–{digits(station.durationMinutes.max)}</bdi> {c.minutes}</Typography>
            {status?.canContinueUnassessed && !active && !complete && <Typography variant="body2" color="text.secondary">{c.skipNote}</Typography>}
          </div>
          <Button variant="outlined" loading={starting} onClick={() => void openLesson()} endIcon={<Arrow size={16} aria-hidden="true" />} sx={{ minHeight: 48, justifySelf: "start" }}>{lessonAction}</Button>
          {startError && <Alert severity="error">{c.startError}</Alert>}
        </>
      ) : (
        <Typography color="text.secondary">{status?.reason === "prerequisite_required" ? c.locked : c.unavailable}</Typography>
      )}
    </Paper>
  );

  return (
    <ReturningDashboard data={data} loading={frameLoading} failed={frameFailed} retry={() => void refetch()}
      targetBand={goal} assessed={Boolean(me?.access?.placementCompleted ?? me?.placementCompleted)} lesson={lesson} />
  ); 
}

export function HomePage() {
  return <BandoraThemeProvider><Dashboard /></BandoraThemeProvider>;
}
