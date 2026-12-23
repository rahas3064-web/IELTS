import { Alert, Button, Dialog, DialogContent, DialogTitle, Paper, Skeleton, Typography, useMediaQuery } from "@mui/material";
import { BookOpen, Check, ChevronLeft, ChevronRight, Clock3, Headphones, Layers, ListChecks, LockKeyhole, Play, Target, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { useT } from "@/src/i18n";
import { api, ApiClientError } from "@/src/lib/api-client";
import { useAuth } from "@/src/auth/auth-provider";
import { PracticeSkillArt } from "../practice/skill-art";
import { speakingLessonCopy } from "../speaking-lesson/copy";
import { stationAction, stationState, type StationEligibility } from "./path-state";
import "./learning-path.css";

const stationApi = "/api/path/stations/station.speaking.foundation.entry";
const text = {
  fa: {
    title: "یادگیری مرحله‌به‌مرحله", description: "از درس‌های باز شروع کن و بعداً از همان مرحله ادامه بده.",
    chapter: "روانی گفتار", skill: "اسپیکینگ · بخش ۱", activity: "درس تعاملی",
    details: "جزئیات درس", close: "بستن جزئیات",
    available: "آمادهٔ شروع", current: "در حال انجام", completed: "تکمیل‌شده", locked: "قفل",
    start: "شروع درس", resume: "ادامهٔ درس", review: "مرور درس", skip: "شروع بدون تعیین سطح",
    skipNote: "این درس را می‌توانی بدون تعیین سطح شروع کنی. سطح زبانت با این درس مشخص نمی‌شود.",
    minutes: "دقیقه", objectives: "هدف‌های درس", stages: "مراحل درس", prerequisites: "شرایط شروع",
    notOpen: "این درس هنوز برای مسیر تو باز نشده است.",
    previous: "ابتدا درس پیش‌نیاز را کامل کن.", premium: "دسترسی به این درس به اشتراک پریمیوم نیاز دارد.",
    placement: "برای باز شدن درس، ابتدا تعیین سطح را انجام بده.",
    noLesson: "فعلاً درس منتشرشده‌ای برای مسیر تو نمایش داده نمی‌شود.",
    noNext: "فصل بعد هنوز منتشر نشده است.", next: "ادامهٔ مسیر", legend: "راهنمای وضعیت درس‌ها",
    retry: "تلاش دوباره", loadError: "دریافت مسیر یادگیری ممکن نشد.", startError: "باز کردن درس ممکن نشد. دوباره تلاش کن.",
  },
  en: {
    title: "Learn step by step", description: "Start an available lesson and pick up where you left off.",
    chapter: "Fluency foundations", skill: "Speaking · Part 1", activity: "Interactive lesson",
    details: "Lesson details", close: "Close lesson details",
    available: "Ready to start", current: "In progress", completed: "Complete", locked: "Locked",
    start: "Start lesson", resume: "Continue lesson", review: "Review lesson", skip: "Start without placement",
    skipNote: "You can take this lesson without placement. It won’t assess your level.",
    minutes: "min", objectives: "Lesson objectives", stages: "Lesson stages", prerequisites: "Entry requirements",
    notOpen: "This lesson isn’t open on your path yet.",
    previous: "Complete the prerequisite lesson first.", premium: "This lesson requires a Premium subscription.",
    placement: "Take the placement test to unlock this lesson.",
    noLesson: "There are no published lessons to show on your path yet.",
    noNext: "The next chapter hasn’t been published yet.", next: "Coming next", legend: "Lesson status guide",
    retry: "Try again", loadError: "We couldn’t load your learning path.", startError: "We couldn’t open the lesson. Try again.",
  },
} as const;

type LessonMetadata = {
  lesson: { objectives: { fa: string; en: string }[]; steps: { id: string }[] };
};

function Path({ userId }: { userId?: string }) {
  const { locale, dir, digits } = useT();
  const c = text[locale];
  const navigate = useNavigate();
  const desktop = useMediaQuery("(min-width: 1150px)");
  const [dialog, setDialog] = useState(false);
  const [data, setData] = useState<StationEligibility | null>();
  const [metadata, setMetadata] = useState<LessonMetadata["lesson"]>();
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [startError, setStartError] = useState(false);
  const [starting, setStarting] = useState(false);
  const startKey = useRef<string>(null);
  const busy = useRef(false);
  const lessonId = data?.resumeExecutionId ?? data?.completedExecutionId;
  const detailsTitle = desktop ? "lp-details-title" : "lp-sheet-title";

  useEffect(() => {
    if (!userId) return;
    const request = new AbortController();
    setData(undefined);
    setLoadError(false);
    void api.get<StationEligibility>(stationApi + "/eligibility", { signal: request.signal })
      .then((value) => { if (!request.signal.aborted) setData(value); })
      .catch((cause) => {
        if (request.signal.aborted) return;
        if (cause instanceof ApiClientError && cause.status === 404) setData(null);
        else setLoadError(true);
      });
    return () => request.abort();
  }, [retry, userId]);

  useEffect(() => {
    setMetadata(undefined);
    if (!lessonId) return;
    const request = new AbortController();
    void api.get<LessonMetadata>("/api/lesson-executions/" + encodeURIComponent(lessonId), { signal: request.signal })
      .then(({ lesson }) => { if (!request.signal.aborted) setMetadata(lesson); })
      .catch(() => undefined);
    return () => request.abort();
  }, [lessonId]);

  async function openLesson() {
    const action = data && stationAction(data);
    if (!action || busy.current) return;
    if ("url" in action) {
      navigate(action.url);
      return;
    }
    busy.current = true;
    setStarting(true);
    setStartError(false);
    startKey.current ??= crypto.randomUUID();
    try {
      const { lessonUrl } = await api.post<{ lessonUrl: string }>(stationApi + "/start", action, {
        idempotencyKey: startKey.current,
      });
      navigate(lessonUrl);
    } catch {
      setStartError(true);
    } finally {
      busy.current = false;
      setStarting(false);
    }
  }

  const station = data?.station;
  const state = data ? stationState(data) : "locked";
  const action = data && stationAction(data);
  const blocked = data?.reason === "prerequisite_required" ? c.previous : data?.reason === "entitlement_required" ? c.premium :
    data?.reason === "placement_choice_required" ? c.placement : c.notOpen;
  const stageCopy = speakingLessonCopy[locale];
  const stageNames: Record<string, string> = {
    s01_learn: stageCopy.learn, s02_guided: stageCopy.guided, s03_first: stageCopy.first,
    s04_review: stageCopy.review, s05_repeat: stageCopy.second, s06_compare: stageCopy.compare,
  };
  const stages = metadata?.steps.map(({ id }) => stageNames[id]).filter(Boolean) ?? [];
  const Direction = dir === "rtl" ? ChevronLeft : ChevronRight;
  const StatusIcon = state === "completed" ? Check : state === "locked" ? LockKeyhole : state === "current" ? Play : BookOpen;
  const label = state === "completed" ? c.review : state === "current" ? c.resume : data?.canContinueUnassessed ? c.skip : c.start;
  const duration = station && <span><bdi dir="ltr">{digits(station.durationMinutes.min)}–{digits(station.durationMinutes.max)}</bdi> {c.minutes}</span>;
  const details = station && <>
    <div className="lp-detail-lead">
      <span className="lp-icon lp-detail-icon"><Headphones size={27} aria-hidden="true" /></span>
      <div>
        <div className="lp-status" data-state={state}><StatusIcon size={15} aria-hidden="true" />{c[state]}</div>
        <Typography component="h3" variant="h3">{station.title[locale]}</Typography>
      </div>
    </div>
    {!!metadata?.objectives.length && <div className="lp-detail-section">
      <Typography component="h4" variant="subtitle1"><Target size={18} aria-hidden="true" />{c.objectives}</Typography>
      <ul>{metadata.objectives.map((objective) => <li key={objective.en}>{objective[locale]}</li>)}</ul>
    </div>}
    <div className="lp-detail-section">
      <p className="lp-meta"><Clock3 size={17} aria-hidden="true" />{duration}</p>
      {state === "locked" || (state === "available" && data?.canContinueUnassessed) ? <>
        <Typography component="h4" variant="subtitle1"><Layers size={18} aria-hidden="true" />{c.prerequisites}</Typography>
        <p>{state === "locked" ? blocked : c.skipNote}</p>
      </> : null}
    </div>
    {!!stages.length && <div className="lp-detail-section">
      <Typography component="h4" variant="subtitle1"><ListChecks size={18} aria-hidden="true" />{c.stages}</Typography>
      <ol>{stages.map((name) => <li key={name}>{name}</li>)}</ol>
    </div>}
    {startError && <Alert severity="error">{c.startError}</Alert>}
    {action && <Button variant="contained" loading={starting} onClick={() => void openLesson()} endIcon={<Direction size={18} />}>{label}</Button>}
  </>;

  return <section className="lp-page" aria-labelledby="lp-title">
    <Paper variant="outlined" className="lp-intro">
      <div className="lp-intro-copy">
        <div className="lp-art lp-intro-art"><PracticeSkillArt skill="reading" /></div>
        <div><Typography id="lp-title" component="h2" variant="h4">{c.title}</Typography><p>{c.description}</p></div>
      </div>
      <ul className="lp-legend" aria-label={c.legend}>
        <li className="lp-status" data-state="completed"><Check size={15} aria-hidden="true" />{c.completed}</li>
        <li className="lp-status" data-state="current"><Play size={15} aria-hidden="true" />{c.current}</li>
        <li className="lp-status" data-state="locked"><LockKeyhole size={15} aria-hidden="true" />{c.locked}</li>
      </ul>
    </Paper>
    {loadError ? <Alert severity="error" action={<Button onClick={() => setRetry((n) => n + 1)}>{c.retry}</Button>}>{c.loadError}</Alert> :
      data === undefined ? <Skeleton variant="rounded" height={192} aria-busy="true" /> :
      !station ? <Paper variant="outlined" className="lp-empty"><BookOpen size={24} aria-hidden="true" /><p>{c.noLesson}</p></Paper> :
      <div className="lp-layout">
        <div className="lp-collection">
        <Paper component="section" variant="outlined" className="lp-chapter" aria-labelledby="lp-chapter-title">
          <div className="lp-chapter-header">
            <div className="lp-art"><PracticeSkillArt skill="speaking" /></div>
            <div>
              <span className="lp-kicker">{c.skill}</span>
              <Typography id="lp-chapter-title" component="h3" variant="h3">{c.chapter}</Typography>
            </div>
          </div>
          <Button className="lp-lesson" variant="text"
            data-state={state}
            aria-haspopup={desktop ? undefined : "dialog"}
            aria-controls={desktop ? "lp-details" : dialog ? "lp-sheet" : undefined}
            aria-expanded={desktop ? undefined : dialog}
            onClick={() => {
              if (!desktop) setDialog(true);
              else document.getElementById("lp-details")?.focus({ preventScroll: true });
            }}>
            <span className="lp-icon"><StatusIcon size={22} aria-hidden="true" /></span>
            <span className="lp-lesson-text"><strong>{station.title[locale]}</strong><span>{c.activity}</span></span>
            <span className="lp-meta lp-row-duration"><Clock3 size={15} aria-hidden="true" />{duration}</span>
            <span className="lp-status" data-state={state}><StatusIcon size={15} aria-hidden="true" />{c[state]}</span>
            <Direction className="lp-chevron" size={18} aria-hidden="true" />
          </Button>
        </Paper>
        <div className="lp-next"><BookOpen size={19} aria-hidden="true" /><div><strong>{c.next}</strong><p>{c.noNext}</p></div></div>
        </div>
        {desktop ? <Paper component="aside" id="lp-details" aria-labelledby={detailsTitle} variant="outlined" className="lp-details" tabIndex={-1}>
          <Typography id={detailsTitle} component="h3" variant="subtitle1">{c.details}</Typography>
          {details}
        </Paper> :
          <Dialog open={dialog} onClose={() => setDialog(false)} aria-labelledby={detailsTitle}
            slotProps={{ paper: { id: "lp-sheet", className: "lp-sheet" }, container: { className: "lp-sheet-anchor" } }}>
            <DialogTitle id={detailsTitle} className="lp-sheet-heading">{c.details}
              <Button autoFocus aria-label={c.close} onClick={() => setDialog(false)}><X size={20} aria-hidden="true" /></Button>
            </DialogTitle>
            <DialogContent className="lp-details">{details}</DialogContent>
          </Dialog>}
      </div>}
  </section>;
}

export function LearningPathPage() {
  const userId = useAuth().me?.user.id;
  return <BandoraThemeProvider><Path key={userId} userId={userId} /></BandoraThemeProvider>;
}
