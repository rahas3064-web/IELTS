import { Alert, Button, Checkbox, FormControlLabel, Paper, TextField } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { useT } from "@/src/i18n";
import { api, ApiClientError } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { CardSkeleton } from "@/components/features/bandora/panel/ui/states";
import "./plan-setup.css";

export type ScheduleDay = { day: string; state: "study" | "rest" | "exam" };
type Activity = { setId: string; titleFa: string; titleEn: string; whyFa: string | null; whyEn: string | null; minutes: number };
type Preview = {
  days: (ScheduleDay & { tasks: Activity[]; completedCount: number })[];
  dailyMinutes: number;
  studyDays: number[];
  version: string;
  examDate: string | null;
  examType: "academic" | "general" | null;
  targetBand: number | null;
  sourceId: string | null;
  supportedBands: { skill: string; band: number }[];
  hasPlan: boolean;
  scheduledMinutes: number;
};

const copy = {
  fa: {
    title: "برنامه‌ات رو بساز", timing: "زمان مطالعه", minutes: "دقیقه در روز", days: "روزهای مطالعه",
    goal: "هدف و تعیین‌سطح", target: "نمرهٔ هدف", exam: "نوع آزمون", date: "تاریخ آزمون",
    academic: "آکادمیک", general: "جنرال", unknown: "ثبت نشده", preliminary: "برنامهٔ اولیه با تمرین‌های پایه",
    based: "بر اساس آخرین تعیین‌سطح هم‌نوع با آزمونت", noBands: "برای این نتیجه تخمین معتبر نمره نداریم.",
    preview: "برنامهٔ هفت روز آینده", scheduled: "دقیقه تمرین", study: "روز تمرین", rest: "استراحت", restCount: "روز استراحت",
    examDay: "روز آزمون یا بعد از آن", unavailable: "تمرین مناسب در این روز پیدا نشد", completed: "فعالیت انجام‌شده",
    update: "دیدن پیش‌نمایش با این تنظیمات", confirm: "تأیید و ساخت برنامه", apply: "تأیید تغییرات برنامه",
    back: "بازگشت", retry: "تلاش دوباره", changed: "پیش‌نمایش تغییر کرده. برنامه را دوباره بررسی کن.",
    empty: "با این زمان‌بندی، تمرین قابل انجامی برای افزودن پیدا نشد.",
    keep: "فعالیت‌های انجام‌شده و عقب‌افتاده را نگه می‌داریم. فعالیت‌های باقی‌مانده از امروز طبق این پیش‌نمایش تغییر می‌کنند.",
    incomplete: "بعضی روزهای انتخابی تمرین قابل انجام ندارند.",
    validation: "دست‌کم یک روز انتخاب کن و زمان روزانه را بین ۱۰ تا ۲۴۰ دقیقه بگذار.",
    loading: "در حال آماده‌کردن پیش‌نمایش", saving: "در حال ذخیره",
  },
  en: {
    title: "Build your study plan", timing: "Study time", minutes: "Minutes per day", days: "Study days",
    goal: "Goal and placement", target: "Target band", exam: "Test type", date: "Test date",
    academic: "Academic", general: "General Training", unknown: "Not set", preliminary: "An initial plan with foundational practice",
    based: "Based on the latest placement for your test type", noBands: "This placement has no supported band estimates.",
    preview: "Your next seven days", scheduled: "min scheduled", study: "study days", rest: "Rest", restCount: "rest days",
    examDay: "Test day or later", unavailable: "No suitable practice for this day", completed: "completed activities",
    update: "Preview these settings", confirm: "Confirm and create plan", apply: "Confirm plan changes",
    back: "Back", retry: "Try again", changed: "Your preview has changed. Review it again before confirming.",
    empty: "There’s no available practice to add with these settings.",
    keep: "Completed and overdue activities stay in your plan. This preview replaces the remaining activities from today onward.",
    incomplete: "Some selected days have no suitable activities.",
    validation: "Pick at least one day and enter 10–240 minutes per day.",
    loading: "Preparing preview", saving: "Saving",
  },
} as const;

export function planDate(day: string, locale: "fa" | "en", narrow = false) {
  return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", {
    timeZone: "Asia/Tehran", weekday: "short", day: "numeric", ...(narrow ? {} : { month: "short" }),
  }).format(new Date(day + "T12:00:00Z"));
}

export function PlanSetupPage() {
  return <BandoraThemeProvider><Setup /></BandoraThemeProvider>;
}

function Setup() {
  const i18n = useT();
  const { locale, digits, t } = i18n;
  const weekDays = locale === "fa" ? ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"] : ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  const c = copy[locale];
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const back = params.get("from") === "plan" ? "/app/plan" : "/app/placement/result";
  const [preview, setPreview] = useState<Preview | null>(null);
  const [minutes, setMinutes] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const [revision, retry] = useState(0);
  const minutesValue = Number(minutes);
  const studyCount = preview?.days.filter((day) => day.tasks.length > 0).length ?? 0;
  const restCount = preview?.days.filter((day) => day.state === "rest").length ?? 0;
  const daysValue = [...days].sort().join(",");
  const valid = Number.isInteger(minutesValue) && minutesValue >= 10 && minutesValue <= 240 && days.length > 0;
  const changed = Boolean(preview && (minutesValue !== preview.dailyMinutes || daysValue !== preview.studyDays.join(",")));

  useEffect(() => {
    const controller = new AbortController();
    api.get<Preview>("/api/placement/plan/preview", { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted) return;
      setPreview(data);
      setMinutes(String(data.dailyMinutes));
      setDays(data.studyDays);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(errorText(failure, i18n));
    });
    return () => controller.abort();
  }, [revision, i18n]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending.current || !preview || !valid) return;
    if (!changed && preview.scheduledMinutes === 0) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    const refresh = () => api.get<Preview>("/api/placement/plan/preview?minutes=" + minutesValue + "&days=" + daysValue);
    try {
      if (changed) setPreview(await refresh());
      else {
        await api.post("/api/placement/plan", { dailyMinutes: minutesValue, studyDays: days, version: preview.version });
        navigate("/app/plan");
      }
    } catch (failure) {
      if (failure instanceof ApiClientError && failure.status === 409) {
        try {
          setPreview(await refresh());
          setError(c.changed);
        } catch (refreshFailure) {
          setError(errorText(refreshFailure, i18n));
        }
      } else setError(errorText(failure, i18n));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="ps-page" aria-labelledby="ps-title">
    <h2 id="ps-title">{c.title}</h2>
    {!preview && error && <Alert role="alert" severity="error" action={<Button onClick={() => { setError(null); retry((value) => value + 1); }}>{c.retry}</Button>}>{error}</Alert>}
    {!preview && !error && <div role="status" aria-label={c.loading}><CardSkeleton /></div>}
    {!preview ? <Button component={Link} to={back}>{c.back}</Button> :
      <form noValidate onSubmit={submit}>
        <div className="ps-grid">
          <div className="ps-column">
            <Paper component="section" variant="outlined" className="ps-card" aria-labelledby="ps-time">
              <h3 id="ps-time">{c.timing}</h3>
              <div className="ps-presets">{[15, 25, 45].map((value) => <Button key={value} type="button" variant={minutesValue === value ? "contained" : "outlined"}
                aria-pressed={minutesValue === value} disabled={busy} onClick={() => setMinutes(String(value))}>{digits(value)}</Button>)}</div>
              <TextField fullWidth size="small" type="number" label={c.minutes} value={minutes} disabled={busy}
                onChange={(event) => setMinutes(event.target.value)} slotProps={{ htmlInput: { min: 10, max: 240 } }} />
              <fieldset disabled={busy}><legend>{c.days}</legend><div className="ps-weekdays">
                {[0, 1, 2, 3, 4, 5, 6].map((day) => <FormControlLabel key={day} label={weekDays[day]}
                  control={<Checkbox checked={days.includes(day)} onChange={(_, checked) =>
                    setDays((current) => checked ? [...current, day] : current.filter((entry) => entry !== day))} />} />)}
              </div></fieldset>
              {!valid && <p className="ps-muted" role="status">{c.validation}</p>}
            </Paper>
            <Paper component="section" variant="outlined" className="ps-card" aria-labelledby="ps-goal">
              <h3 id="ps-goal">{c.goal}</h3>
              <dl className="ps-facts">
                <div><dt>{c.exam}</dt><dd>{preview.examType ? c[preview.examType] : c.unknown}</dd></div>
                <div><dt>{c.target}</dt><dd>{preview.targetBand == null ? c.unknown : digits(preview.targetBand.toFixed(1))}</dd></div>
                <div><dt>{c.date}</dt><dd>{preview.examDate ? planDate(preview.examDate, locale) : c.unknown}</dd></div>
              </dl>
              <p>{preview.sourceId && preview.supportedBands.length ? c.based : c.preliminary}</p>
              {preview.supportedBands.length > 0 && <p className="ps-muted">{preview.supportedBands.map(({ skill, band }) => t("placement.skill." + skill) + " " + digits(band.toFixed(1))).join(" · ")}</p>}
              {preview.sourceId && !preview.supportedBands.length && <p className="ps-muted">{c.noBands}</p>}
            </Paper>
          </div>
          <div className="ps-column" aria-busy={busy} aria-live="polite">
            <Paper component="section" elevation={0} className="ps-summary" aria-labelledby="ps-preview">
              <h3 id="ps-preview">{c.preview}</h3>
              <strong>{digits(preview.scheduledMinutes)} {c.scheduled}</strong>
              <span>{digits(studyCount)} {locale === "en" && studyCount === 1 ? "study day" : c.study} · {digits(restCount)} {locale === "en" && restCount === 1 ? "rest day" : c.restCount}</span>
            </Paper>
            <Paper variant="outlined" className="ps-card">
              <ol className="ps-days">{preview.days.map((day) => <li key={day.day}>
                <time dateTime={day.day}>{planDate(day.day, locale)}</time>
                <div>{day.completedCount > 0 && <small>{digits(day.completedCount)} {locale === "en" && day.completedCount === 1 ? "completed activity" : c.completed}</small>}
                  {day.tasks.length > 0 ? day.tasks.map((task) => <div key={task.setId}>
                    <strong>{locale === "fa" ? task.titleFa : task.titleEn}</strong>
                    <span> · {digits(task.minutes)} {t("plan.minutes")}</span>
                    {(locale === "fa" ? task.whyFa : task.whyEn) && <small>{locale === "fa" ? task.whyFa : task.whyEn}</small>}
                  </div>) : <span>{day.state === "rest" ? c.rest : day.state === "exam" ? c.examDay : !day.completedCount ? c.unavailable : null}</span>}
                </div>
              </li>)}</ol>
              {preview.scheduledMinutes === 0 ? <p className="ps-muted">{c.empty}</p> :
                preview.days.some((day) => day.state === "study" && !day.tasks.length && !day.completedCount) && <p className="ps-muted">{c.incomplete}</p>}
            </Paper>
          </div>
        </div>
        <div className="ps-actions">
          {error && <Alert role="alert" severity="error">{error}</Alert>}
          {preview.hasPlan && <p className="ps-muted">{c.keep}</p>}
          <Button type="submit" variant="contained" className="ps-primary" disabled={busy || !valid || (!changed && preview.scheduledMinutes === 0)}>
            {busy ? c.saving : changed ? c.update : preview.hasPlan ? c.apply : c.confirm}
          </Button>
          <Button component={Link} to={back}>{c.back}</Button>
        </div>
      </form>}
  </section>;
}
