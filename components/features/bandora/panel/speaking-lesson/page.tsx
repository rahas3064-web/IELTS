import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from "@mui/material";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, Headphones, Mic, RotateCcw, Square, CalendarCheck, Flame } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useT } from "@/src/i18n";
import { ApiClientError, api } from "@/src/lib/api-client";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { Logo } from "../ui/logo";
import { useFrame } from "../shell/frame-context";
import { useRecorder } from "../speaking/use-recorder";
import { speakingLessonCopy as dictionary } from "./copy";
import { LessonAudio } from "./audio-player";
import { LiveWaveform } from "./live-waveform";

type Copy = typeof dictionary.fa | typeof dictionary.en;
type Bi = { fa: string; en: string };
type Choice = { id: string; label: Bi };
type Slot = "r01_first" | "r02_repeat";
type Recording = { id: string };
type MarkMoment = (id: string, seconds: number) => void;
type Activity = {
  id: string; kind: string; prompt: Bi; options?: Choice[]; example?: string; assetIds?: string[];
  check?: { prompt: Bi; options: Choice[] };
};
type View = {
  state: string; currentActivityId: string | null; currentStepId: string | null; canComplete: boolean;
  permittedActivities: string[]; recordings: Record<Slot, Recording | null>;
  completedActivities: string[]; remainingActivities: string[];
  receipt: { next: { available: boolean } } | null;
  review: { recordingId: string; actionId: string } | null;
  lesson: {
    title: Bi; instruction: Bi; question: { prompt: Bi }; transferQuestion: Bi; objectives: Bi[];
    activities: Activity[]; actions: Choice[]; assets: { id: string; transcript: Bi }[];
  };
};

function message(error: unknown, c: Copy) {
  const reason = error instanceof ApiClientError ? error.details?.reason : undefined;
  switch (reason) {
    case "audio_too_long": return c.audioTooLong;
    case "audio_too_large": return c.audioTooLarge;
    case "audio_format": return c.audioFormat;
    case "audio_corrupt": return c.audioCorrupt;
    case "silent": return c.silent;
    case "background_noise": return c.noise;
    case "speech_uncertain": return c.uncertain;
    case "duplicate_audio": return c.duplicate;
    case "invalid_marker": return c.markerInvalid;
    case "stale_recording":
    case "completion_requirements_missing":
    case "recording_unavailable": return c.recovery;
    default: return error instanceof ApiClientError && error.status === 404 ? c.access :
      error instanceof ApiClientError && error.code !== "network_error" ? c.error : c.network;
  }
}

function English({ children }: { children: ReactNode }) {
  return <Typography className="vr-english" variant="assessment" lang="en" dir="ltr" sx={{ textAlign: "start" }}>{children}</Typography>;
}

function selectField(label: string, value: string, setValue: (value: string) => void, options: { id: string; text: string }[]) {
  return (
    <TextField select label={label} value={value} onChange={(event) => setValue(event.target.value)} fullWidth>
      {options.map(({ id, text }) => <MenuItem key={id} value={id}>{text}</MenuItem>)}
    </TextField>
  );
}

function AnswerCards({ label, value, choose, options, result }: {
  label: string; value: string; choose: (value: string) => void;
  options: { id: string; text: string }[]; result?: "right" | "wrong";
}) {
  return (
    <fieldset className="vr-answers" disabled={result === "right"}>
      <legend>{label}</legend>
      {options.map((option) => (
        <label key={option.id} className="vr-answer" data-result={value === option.id ? result : undefined}>
          <input type="radio" name="lesson-answer" value={option.id} checked={value === option.id} onChange={() => choose(option.id)} />
          <span>{option.text}</span>
          {value === option.id && result === "right" && <Check size={18} aria-hidden="true" />}
        </label>
      ))}
    </fieldset>
  );
}

function markerSeconds(value: string) {
  const ascii = value.trim().replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15)).replace("٫", ".");
  return /^\d+(?:\.\d+)?$/.test(ascii) ? Number(ascii) : Number.NaN;
}

export async function uploadPilotAudio(url: string, blob: Blob, key: string) {
  const response = await fetch(url, {
    method: "POST", credentials: "same-origin", body: blob,
    headers: { "Content-Type": blob.type, "Idempotency-Key": key },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiClientError({ status: response.status, code: body?.error?.code ?? "upload_failed", details: body?.error?.details });
  }
}

function RecorderPanel({ c, uploadUrl, refreshed, onUnsaved }: { c: Copy; uploadUrl?: string; refreshed?: () => Promise<void>; onUnsaved?: (value: boolean) => void }) {
  const recording = useRecorder(1, true);
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const upload = useRef<{ blob: Blob; key: string } | null>(null);
  const { digits } = useT();
  const isRecording = recording.phase === "recording";
  const unsaved = isRecording || Boolean(recording.blob) || starting;
  useEffect(() => {
    onUnsaved?.(unsaved);
    return () => onUnsaved?.(false);
  }, [onUnsaved, unsaved]);
  async function send() {
    if (!uploadUrl || !recording.blob || busy) return;
    if (upload.current?.blob !== recording.blob) upload.current = { blob: recording.blob, key: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      await uploadPilotAudio(uploadUrl, upload.current.blob, upload.current.key);
      await refreshed?.();
    } catch (caught) {
      setError(message(caught, c));
    } finally { setBusy(false); }
  }
  function start() {
    setError("");
    setStarting(true);
    void recording.start().finally(() => setStarting(false));
  }
  return (
    <Stack className="vr-studio" component={Paper} variant="outlined" spacing={2}
      data-phase={starting ? "starting" : recording.phase} aria-busy={busy || starting}>
      <Typography>{uploadUrl ? c.readiness : c.localOnly}</Typography>
      {recording.phase === "denied" && <Alert severity="warning">{c.audioDenied}</Alert>}
      {recording.phase === "unsupported" && <Alert severity="warning">{c.audioUnsupported}</Alert>}
      {recording.phase === "error" && <Alert severity="error">{c.audioError}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}
      {recording.phase === "recording" ? (
        <>
          <Typography role="status" className="vr-record-live"><span aria-hidden="true" />{c.recording}</Typography>
          <Typography className="vr-timer" role="timer" aria-live="off">
            <bdi dir="ltr">{digits(Math.floor(recording.elapsed / 60))}:{digits(String(recording.elapsed % 60).padStart(2, "0"))}</bdi>
          </Typography>
          <LiveWaveform stream={recording.liveStream} />
          <Button variant="outlined" startIcon={<Square size={16} />} onClick={recording.stop}>{c.stop}</Button>
        </>
      ) : recording.audioUrl ? (
        <>
          <LessonAudio key={recording.audioUrl} src={recording.audioUrl} label={c.replay} />
          {uploadUrl && <Typography variant="body2">{c.recordingNotice}</Typography>}
          {uploadUrl && <Button variant="contained" disabled={busy} onClick={() => void send()}>{busy ? c.uploading : c.upload}</Button>}
          <Button startIcon={<RotateCcw size={16} />} disabled={busy} onClick={() => { recording.discard(); setError(""); }}>{c.redo}</Button>
        </>
      ) : (
        <button type="button" className="vr-record-action" disabled={starting} onClick={start}>
          <span className="vr-studio-mark" aria-hidden="true" />
          <span>{starting ? c.microphone : c.record}</span>
        </button>
      )}
    </Stack>
  );
}

function LessonForm({ item, view, base, onSaved, renderRecordings }: {
  item: Activity; view: View; base: string; onSaved: () => Promise<void>;
  renderRecordings: (mark?: MarkMoment) => ReactNode;
}) {
  const { locale, digits } = useT();
  const c = dictionary[locale];
  const [optionId, choose] = useState("");
  const [spoken, setSpoken] = useState(false);
  const [listened, setListened] = useState(false);
  const [observation, setObservation] = useState("");
  const [actionId, setAction] = useState("");
  const [markerRecording, setMarkerRecording] = useState("");
  const [markerTime, setMarkerTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "right" | "wrong" | "error"; text: string }>();
  const review = item.kind === "review";
  const compare = item.kind === "reflection";
  const first = view.recordings.r01_first;
  const second = view.recordings.r02_repeat;
  const options = item.options ?? item.check?.options;
  const seconds = markerSeconds(markerTime);
  const invalidMarker = !Number.isFinite(seconds) || seconds < 0 || seconds > 61;
  const localized = (choices: Choice[]) => choices.map(({ id, label }) => ({ id, text: label[locale] }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const body = item.id === "intro" ? { acknowledged: true } :
        review ? { listened, recordingId: first?.id, observation, actionId } :
        compare ? { listened, firstId: first?.id, secondId: second?.id, reflection: optionId, actionId,
          marker: { recordingId: markerRecording, timeMs: Math.round(seconds * 1000) } } :
        { optionId, spoken };
      if (accepted) {
        await onSaved();
        return;
      }
      const result = await api.put<{ correct: boolean; explanation?: Bi }>(base + "/activities/" + item.id, body);
      if (!result.correct) setFeedback({ kind: "wrong", text: result.explanation?.[locale] ?? c.retry });
      else if (options && !compare) {
        setAccepted(true);
        const explanation = item.id === "l01_compare" ? c.whyPause : item.id === "l02_notice" ? c.whyDescribe :
          item.id === "g02_repair" ? c.whyContinue : "";
        setFeedback({ kind: "right", text: [c.right, explanation].join(" ").trim() });
      }
      else await onSaved();
    } catch (caught) {
      setFeedback({ kind: "error", text: message(caught, c) });
    }
    finally { setBusy(false); }
  }
  const missing = (options && !optionId) || (item.kind === "guided" && !spoken) ||
    (review && (!listened || !observation || !actionId)) || (compare && (!listened || !actionId || !markerRecording || invalidMarker));
  const audioIds = item.assetIds ?? [];
  const answers = audioIds.filter((id) => id !== "a01_question");
  return (
    <>
    {compare && <>
      <Typography>{c.compareHint}</Typography>
      {renderRecordings((id, time) => {
        setMarkerRecording(id);
        setMarkerTime(String(time));
        setFeedback(undefined);
      })}
      <div role="status" className="vr-mark-status">
        {markerRecording && !invalidMarker && <>{c.marked} · {first?.id === markerRecording ? c.first : c.second} · <bdi dir="ltr">{digits(markerTime)}</bdi> {locale === "fa" ? "ثانیه" : "s"}</>}
      </div>
    </>}
    <Stack component="form" className="vr-activity-form" onSubmit={(event) => void submit(event)} spacing={3} aria-busy={busy}>
      <Typography className="vr-prompt">{locale === "fa" ? item.prompt.fa.split(/([A-Za-z][A-Za-z ,.’…]*[A-Za-z.…])/g).map((part, i) =>
        i % 2 ? <bdi dir="ltr" lang="en" key={i}>{part}</bdi> : part) : item.prompt.en}</Typography>
      {item.example && <details className="vr-model"><summary>{c.reveal}</summary><English>{item.example}</English></details>}
      {audioIds.length > 0 && <div className="vr-listen-grid">{audioIds.map((id) => {
        const asset = view.lesson.assets.find((entry) => entry.id === id);
        const question = id === "a01_question";
        const label = question ? c.questionAudio : c.answerAudio + " " + digits(answers.indexOf(id) + 1);
        return asset && (
          <Box component="figure" className="vr-example" data-question={question || undefined} key={id} sx={{ m: 0 }}>
            <LessonAudio src={base + "/assets/" + id + "/audio"} label={label} />
            <details><summary>{c.transcript} · {label}</summary>
              <English>{asset.transcript.en}</English>{locale === "fa" && <Typography>{asset.transcript.fa}</Typography>}
            </details>
          </Box>
        );
      })}</div>}
      {item.check && <Typography>{item.check.prompt[locale]}</Typography>}
      {options && <AnswerCards label={c.choose} value={optionId} options={localized(options)}
        result={accepted ? "right" : feedback?.kind === "wrong" ? "wrong" : undefined}
        choose={(value) => { choose(value); setFeedback(undefined); }} />}
      {item.kind === "guided" && <FormControlLabel control={<Checkbox disabled={accepted || busy} checked={spoken} onChange={(event) => setSpoken(event.target.checked)} />} label={c.guidedSpoken} />}
      {(review || compare) && (
        <>
          <FormControlLabel control={<Checkbox checked={listened} onChange={(event) => setListened(event.target.checked)} />} label={review ? c.listening : c.compareListening} />
          {review && selectField(c.observation, observation, setObservation, ["continued", "restarted", "simplified", "unsure"].map((id) => ({ id, text: c[id as "continued"] })))}
          {compare && selectField(c.markerRecording, markerRecording, setMarkerRecording, [
            { id: first?.id ?? "", text: c.first }, { id: second?.id ?? "", text: c.second },
          ])}
          {compare && <TextField label={c.marker} value={markerTime}
            error={markerTime !== "" && invalidMarker} helperText={markerTime !== "" && invalidMarker ? c.markerInvalid : undefined}
            slotProps={{ htmlInput: { inputMode: "decimal", dir: "ltr" } }} onChange={(event) => setMarkerTime(event.target.value)} />}
          {selectField(review ? c.strategy : c.action, actionId, setAction, localized(view.lesson.actions))}
        </>
      )}
      {feedback && <Alert className="vr-answer-feedback" role={feedback.kind === "error" ? "alert" : "status"} severity={feedback.kind === "right" ? "success" : feedback.kind === "wrong" ? "warning" : "error"}>{feedback.text}</Alert>}
      <Button type="submit" variant="contained" loading={busy} disabled={!accepted && Boolean(missing)}>
        {accepted ? c.continue : item.id === "intro" ? c.start : options && !compare ? c.checkAnswer : c.submit}
      </Button>
    </Stack>
    </>
  );
}

function Lesson({ id }: { id: string }) {
  const { locale, digits, t } = useT();
  const { data, refetch, failed } = useFrame();
  const c = dictionary[locale];
  const ExitIcon = locale === "fa" ? ArrowRight : ArrowLeft;
  const base = "/api/lesson-executions/" + encodeURIComponent(id);
  const [view, setView] = useState<View>();
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Slot>();
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [unsaved, setUnsaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const activityId = view?.currentActivityId;
  useEffect(() => {
    const controller = new AbortController();
    void api.get<View>(base, { signal: controller.signal }).then(setView).catch((caught) => {
      if (!controller.signal.aborted) setError(message(caught, c));
    });
    return () => controller.abort();
  }, [attempt, base, c]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest(".vr-lesson")?.scrollIntoView({ block: "start" });
  }, [activityId, view?.state]);
  useEffect(() => {
    if (!unsaved) return;
    const preventLoss = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventLoss);
    return () => window.removeEventListener("beforeunload", preventLoss);
  }, [unsaved]);
  async function refresh() {
    setView(await api.get<View>(base));
    setEditing(undefined);
  }
  async function change(path: string, method: "delete" | "post") {
    setBusy(true);
    setError("");
    try {
      await api[method](base + path);
      if (path === "/complete") void refetch();
      await refresh();
    } catch (caught) { setError(message(caught, c)); }
    finally { setBusy(false); }
  }

  if (!view) return <Box className="vr-lesson-workspace">
    <Button component={Link} to="/app" startIcon={<ExitIcon size={18} />}>{c.back}</Button>
    <Alert severity={error ? "error" : "info"} action={error && <Button onClick={() => { setError(""); setAttempt((n) => n + 1); }}>{c.retry}</Button>}>{error || c.loading}</Alert>
  </Box>;
  const intro: Activity = { id: "intro", kind: "intro",
    prompt: { fa: "دو پاسخ کوتاه به یک سؤال ضبط کن. بار دوم، یکی از راهکارهای درس را امتحان کن.", en: "Record two short answers to the same question. Try one of the strategies the second time." } };
  const activity = activityId === "intro" ? intro : view.lesson.activities.find(({ id: key }) => key === activityId);
  const currentSlot = activityId === "r01_first" || activityId === "r02_repeat" ? activityId : undefined;
  const slot = editing ?? currentSlot;
  const readableStage: Record<string, string> = {
    intro: c.intro, s01_learn: c.learn, s02_guided: c.guided, s03_first: c.first, s04_review: c.review,
    s05_repeat: c.second, s06_compare: c.compare,
  };
  const total = view.completedActivities.length + view.remainingActivities.length;
  const done = view.receipt ? total : view.completedActivities.length;
  const stage = view.receipt ? "completed" : view.currentStepId ?? "finish";
  const inCalendar = !failed && data?.week.days.some((day) =>
    day.activities.some((item) => item.type === "lesson" && item.sourceId === id));
  const StageIcon = slot ? Mic : stage === "s01_learn" || stage === "s04_review" || stage === "s06_compare" ? Headphones : BookOpen;
  const strategy = view.review && view.review.recordingId === view.recordings.r01_first?.id
    ? view.lesson.actions.find((choice) => choice.id === view.review?.actionId)?.label[locale] : null;
  const hasRecordings = Boolean(view.recordings.r01_first || view.recordings.r02_repeat);
  const renderRecordings = (mark?: MarkMoment) => (
    <div className="vr-recording-list">
      {(["r01_first", "r02_repeat"] as const).map((id) => {
        const recording = view.recordings[id];
        if (!recording) return null;
        const label = id === "r01_first" ? c.first : c.second;
        return (
          <section className="vr-saved-recording" key={recording.id} aria-label={label}>
            <LessonAudio src={base + "/recordings/" + recording.id + "/audio"} label={label}
              mark={mark ? { label: c.mark, select: (time) => mark(recording.id, time) } : undefined} />
            <Stack direction="row" sx={{ flexWrap: "wrap" }}>
              {!view.receipt && (view.canComplete || view.permittedActivities.length > 0) &&
                <Button disabled={busy || unsaved} onClick={() => setEditing(id)}>{c.replace}</Button>}
              <Button disabled={busy || unsaved} onClick={() => {
                if (window.confirm(view.receipt ? c.delete : id === "r01_first" ? c.replacementNote : c.secondReplacementNote)) {
                  void change("/recordings/" + recording.id, "delete");
                }
              }}>{c.delete}</Button>
            </Stack>
          </section>
        );
      })}
    </div>
  );
  return (
    <Box className="vr-lesson" sx={{ color: "text.primary", bgcolor: "background.default" }}>
      <header className="vr-lesson-top">
        <div className="vr-lesson-top-inner">
          <nav className="vr-lesson-nav" aria-label={c.navigation} onClickCapture={(event) => {
            if (unsaved && (event.target as Element).closest("a") && !window.confirm(c.leaveUnsaved)) event.preventDefault();
          }}>
            <Logo />
            <Button component={Link} className="vr-exit" to="/app" startIcon={<ExitIcon size={18} />}>{c.back}</Button>
          </nav>
          <div className="vr-lesson-meta">
            <Typography component="h1" variant="h4">{view.lesson.title[locale]}</Typography>
            {total > 0 && <div className="vr-lesson-meter">
            <label htmlFor="vr-lesson-progress">{c.progress} <bdi dir="ltr">{digits(done)} / {digits(total)}</bdi></label>
            <progress id="vr-lesson-progress" value={done} max={total} />
            </div>}
          </div>
        </div>
      </header>
      <div className="vr-lesson-workspace">
      <Paper className="vr-lesson-card" data-stage={stage} variant="outlined">
        <Stack spacing={2}>
          <div className={view.receipt ? "vr-completion-heading" : "vr-activity-heading"} key={stage}>
            {view.receipt ? <span className="vr-completion-mark" aria-hidden="true"><Check /></span> : <span className="vr-stage-icon" aria-hidden="true"><StageIcon size={22} /></span>}
            <Typography component="h2" variant="h2" className="vr-lesson-stage" ref={heading} tabIndex={-1}>
              {view.receipt ? c.done : readableStage[stage] ?? c.finish}
            </Typography>
          </div>
          {error && <Alert severity="error">{error}</Alert>}
          {view.receipt && <div className="vr-completion-summary">
            {inCalendar && data && <div className="vr-study-record" role="status">
              <span><CalendarCheck aria-hidden="true" size={19} />{c.inCalendar}</span>
              {data.streak.current > 0 && <span><Flame aria-hidden="true" size={19} />
                {locale === "en" && data.streak.current === 1 ? "1-day study streak" : t("streak.label", { n: digits(data.streak.current) })}</span>}
            </div>}
            <ul>{c.completionItems.map((item) => <li key={item}><Check aria-hidden="true" size={18} />{item}</li>)}</ul>
            {!view.receipt.next.available && <Typography color="text.secondary">{c.nextMissing}</Typography>}
            <Button component={Link} to="/app" variant="contained" disabled={unsaved} startIcon={<ExitIcon size={18} />}>{c.back}</Button>
          </div>}
          {view.currentStepId === "intro" && <ul className="vr-objectives" role="list">{view.lesson.objectives.map((goal, index) => (
            <li key={goal.en}><span aria-hidden="true">{digits(index + 1)}</span>{goal[locale]}</li>
          ))}</ul>}
          {view.currentStepId === "s01_learn" && <Typography className="vr-instruction">{view.lesson.instruction[locale]}</Typography>}
          {(slot || view.currentStepId === "s04_review" || view.currentStepId === "s06_compare") &&
            <div className="vr-question"><p>{c.promptLanguage}</p><English>{view.lesson.question.prompt.en}</English></div>}
          {view.currentStepId === "s04_review" && <Typography>{c.consentNote}</Typography>}
          {slot === "r02_repeat" && strategy && <div className="vr-strategy"><strong>{c.nextTry}</strong><p>{strategy}</p></div>}
          {slot && activity?.kind === "recording" && !editing && <Typography className="vr-instruction">{activity.prompt[locale]}</Typography>}
          {!view.receipt && hasRecordings && (slot || activity?.kind !== "reflection" || !view.permittedActivities.includes(activity.id)) && renderRecordings()}
          {slot && (editing || view.permittedActivities.includes(slot)) && (
            <Stack spacing={2}>
              {editing && <Alert severity="info">{slot === "r01_first" ? c.replacementNote : c.secondReplacementNote}</Alert>}
              <RecorderPanel key={slot + String(Boolean(editing))} c={c} uploadUrl={base + "/activities/" + slot + "/recordings"} refreshed={refresh} onUnsaved={setUnsaved} />
              {editing && <Button onClick={() => setEditing(undefined)}>{c.cancel}</Button>}
            </Stack>
          )}
          {!slot && activity && view.permittedActivities.includes(activity.id) &&
            <LessonForm key={activity.id} item={activity} view={view} base={base} onSaved={refresh} renderRecordings={renderRecordings} />}
          {!view.receipt && !view.canComplete && view.permittedActivities.length === 0 && <Alert severity="info">{c.access}</Alert>}
          {view.canComplete && !editing && <Button className="vr-finish" variant="contained" loading={busy} disabled={unsaved} onClick={() => void change("/complete", "post")}>{c.finish}</Button>}
        </Stack>
      </Paper>
      {view.receipt && hasRecordings && (
        <details className="vr-lesson-secondary"><summary>{c.previousRecordings}</summary>{renderRecordings()}</details>
      )}
      {(view.canComplete || view.receipt) && !editing && (
            <Box component="details" className="vr-lesson-secondary">
              <summary>{c.transfer}</summary>
              <Stack spacing={2} sx={{ mt: 2 }}>
                <Typography>{c.transferHint}</Typography>
                <English>{view.lesson.transferQuestion.en}</English>
                <RecorderPanel c={c} onUnsaved={setUnsaved} />
              </Stack>
            </Box>
      )}
      </div>
    </Box>
  );
}

export function SpeakingLessonPage() {
  const { executionId } = useParams();
  return executionId ? <BandoraThemeProvider><Lesson key={executionId} id={executionId} /></BandoraThemeProvider> : null;
}
