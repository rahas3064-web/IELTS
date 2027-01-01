import { Alert, Box, Button, Paper } from "@mui/material";
import { DownloadSimple as ArrowDownToLine, Waveform as AudioLines, BookOpen, CalendarBlank as CalendarDays, Headphones, Notebook as NotebookPen } from "@/src/design-system/icons/phosphor";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { useT } from "@/src/i18n";
import { api } from "@/src/lib/api-client";
import { CardSkeleton } from "../ui/states";
import "./report.css";

const icons = { listening: Headphones, reading: BookOpen, writing: NotebookPen, speaking: AudioLines };
type Skill = keyof typeof icons;
type Result = { id: string; date: string; raw: number | null; total: number | null; fa: string; en: string };
type Evidence = { band: number | null; raw: number | null; total: number | null; date: string };
type Report = {
  target: number | null; examDate: string | null; hasAssessment: boolean;
  studyDays: number; completedWork: number; plan: { assigned: number; done: number };
  week: { day: string; count: number }[];
  skills: { skill: Skill; count: number; practice: Result | null; assessment: Evidence | null }[];
  detail: null | {
    history: Result[]; hasMore: boolean; comparison: { before: Result; after: Result } | null;
    mistake: { typeFa: string | null; typeEn: string | null; prompt: string | null; answer: string; correct: string; explanationFa: string | null } | null;
  };
  action: { type: "practice" | "placement"; href: string };
};

const copy = {
  fa: {
    title: "گزارش پیشرفت", periods: "بازهٔ گزارش", time: ["۷ روز", "۳۰ روز", "همهٔ دوره"],
    active: "روز مطالعه", completed: "فعالیت کامل‌شده", plan: "فعالیت‌های برنامه",
    target: "نمرهٔ هدف", date: "تاریخ آزمون", assessment: "تعیین‌سطح", given: "انجام شده", missing: "ثبت نشده",
    skills: "چهار مهارت", week: "فعالیت هفت روز اخیر", next: "قدم بعدی", practice: "رفتن به تمرین", placement: "شروع تعیین‌سطح",
    raw: "پاسخ درست از کل سؤال‌ها", practiceResult: "آخرین نتیجهٔ تمرین", assessedRaw: "تعداد پاسخ درست در تعیین‌سطح",
    estimate: "تخمین تعیین‌سطح · غیررسمی", pending: "ارزیابی نشده", attempts: "تمرین کامل‌شده",
    empty: "با اولین تعیین‌سطح یا تمرین، نتیجه‌ها اینجا ثبت می‌شوند.", noPeriod: "در این بازه نتیجه‌ای ثبت نشده است.",
    latest: "آخرین نتیجه", compare: "دو نتیجه از یک مجموعه سؤال", previous: "قبلی", recent: "آخرین",
    history: "سابقهٔ تمرین", review: "مرور یک پاسخ اشتباه", yours: "پاسخ تو", correct: "پاسخ درست",
    back: "بازگشت به گزارش", more: "صفحهٔ بعد", prior: "صفحهٔ قبل", error: "دریافت گزارش ممکن نشد.", retry: "تلاش دوباره",
  },
  en: {
    title: "Progress report", periods: "Report period", time: ["7 days", "30 days", "All time"],
    active: "Study days", completed: "Activities completed", plan: "Plan activities completed",
    target: "Target band", date: "Test date", assessment: "Placement", given: "Completed", missing: "Not set",
    skills: "Four skills", week: "Last seven days", next: "Next step", practice: "Go to practice", placement: "Start placement",
    raw: "correct answers out of total questions", practiceResult: "Latest practice result", assessedRaw: "Correct answers in placement",
    estimate: "Placement estimate · unofficial", pending: "Unassessed", attempts: "completed practice attempts",
    empty: "Your results will appear here after placement or practice.", noPeriod: "There are no results in this period.",
    latest: "Latest result", compare: "Two results from the same question set", previous: "Earlier", recent: "Latest",
    history: "Practice history", review: "Review a missed question", yours: "Your answer", correct: "Correct answer",
    back: "Back to progress", more: "Next page", prior: "Previous page", error: "Couldn’t load your progress.", retry: "Try again",
  },
} as const;

export function ProgressPage() {
  return <BandoraThemeProvider><ProgressReport /></BandoraThemeProvider>;
}

function ProgressReport() {
  const { locale, digits, t } = useT();
  const c = copy[locale];
  const { skill: requested } = useParams();
  const skill = requested && Object.hasOwn(icons, requested) ? requested as Skill : undefined;
  const [params, setParams] = useSearchParams();
  const period = ["7", "30", "all"].includes(params.get("period") ?? "") ? params.get("period")! : "7";
  const page = /^\d{1,3}$/.test(params.get("page") ?? "") ? Number(params.get("page")) : 0;
  const query = new URLSearchParams({ period, ...(skill ? { skill, page: String(page) } : {}) }).toString();
  const [state, setState] = useState<{ query: string; data?: Report; failed?: boolean }>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.get<Report>("/api/progress?" + query, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setState({ query, data });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ query, failed: true });
    });
    return () => controller.abort();
  }, [query, retry]);

  const selected = state?.query === query ? state : undefined;
  const report = selected?.data;
  const heading = useRef<HTMLHeadingElement>(null);
  const skills = useRef<HTMLDivElement>(null);
  const previousSkill = useRef(skill);
  const returnToSkill = useRef<Skill | undefined>(undefined);

  useEffect(() => {
    if (previousSkill.current === skill) return;
    returnToSkill.current = skill ? undefined : previousSkill.current;
    previousSkill.current = skill;
    const frame = requestAnimationFrame(() => heading.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [skill]);

  useEffect(() => {
    const target = returnToSkill.current;
    if (skill || !report || !target) return;
    const frame = requestAnimationFrame(() => {
      returnToSkill.current = undefined;
      const focused = document.activeElement;
      if (focused === heading.current || focused === document.body || focused?.id === "content") {
        skills.current?.querySelector<HTMLElement>('[data-skill="' + target + '"]')?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [report, skill]);

  const date = (value: string, short = false) => new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", {
    timeZone: "Asia/Tehran", ...(short ? { weekday: "short", day: "numeric" } : { dateStyle: "medium" }),
  }).format(new Date(value.length === 10 ? value + "T12:00:00Z" : value));
  const skillName = (value: Skill) => t("placement.skill." + value);
  const numberPair = (raw: number | null, total: number | null) => raw != null && total != null
    ? <bdi dir="ltr">{digits(raw)} / {digits(total)}</bdi> : null;
  const skillPath = (value?: Skill) => "/app/progress" + (value ? "/" + value : "") + "?period=" + period;
  const practiceTitle = (value: Result) => locale === "fa" ? value.fa : value.en;
  const skillData = report?.skills.find((row) => row.skill === skill);

  function resultSummary(row: Report["skills"][number]) {
    const evidence = row.assessment;
    if (evidence) return <><strong>{evidence.band != null ? digits(evidence.band.toFixed(1)) : numberPair(evidence.raw, evidence.total)}</strong>
      <span>{evidence.band != null ? c.estimate : c.assessedRaw} · {date(evidence.date)}</span></>;
    if (row.practice?.raw != null) return <><strong>{numberPair(row.practice.raw, row.practice.total)}</strong>
      <span>{c.practiceResult} · {date(row.practice.date)}</span></>;
    return <><strong>{c.pending}</strong>{row.practice && <span>{date(row.practice.date)}</span>}</>;
  }

  return <section className="pg-report" aria-labelledby="pg-title">
    <header className="pg-header">
      <div>{skill && <Button component={Link} to={skillPath()}>{c.back}</Button>}
        <h2 id="pg-title" ref={heading} tabIndex={-1}>{skill ? skillName(skill) : c.title}</h2></div>
      <Box className="pg-periods" role="group" aria-label={c.periods}>
        {["7", "30", "all"].map((key, index) => <Button key={key} aria-pressed={key === period} variant={key === period ? "outlined" : "text"}
          onClick={() => setParams({ period: key })}>{c.time[index]}</Button>)}
      </Box>
    </header>
    {selected?.failed ? <Alert severity="error" action={<Button onClick={() => { setState(undefined); setRetry(retry + 1); }}>{c.retry}</Button>}>{c.error}</Alert> :
      !report ? <CardSkeleton /> : <>
      {!skillData ? <>
        <div className="pg-top">
          <Paper className="pg-hero" variant="outlined">
            <div className="pg-figures">
              <div><strong>{digits(report.studyDays)}</strong><span>{c.active}</span></div>
              <div><strong>{digits(report.completedWork)}</strong><span>{c.completed}</span></div>
              {report.plan.assigned > 0 && <div><strong>{numberPair(report.plan.done, report.plan.assigned)}</strong><span>{c.plan}</span></div>}
            </div>
            <div className="pg-book" aria-hidden="true"><BookOpen weight="duotone" /></div>
          </Paper>
          <Paper className="pg-card pg-facts" variant="outlined" component="dl">
            <div><dt>{c.target}</dt><dd>{report.target == null ? c.missing : digits(report.target.toFixed(1))}</dd></div>
            <div><dt>{c.date}</dt><dd>{report.examDate ? date(report.examDate) : c.missing}</dd></div>
            <div><dt>{c.assessment}</dt><dd>{report.hasAssessment ? c.given : c.pending}</dd></div>
          </Paper>
        </div>
        <section><h3>{c.skills}</h3>
          <div className="pg-skills" ref={skills}>{report.skills.map((row) => {
            const Icon = icons[row.skill];
            return <Button key={row.skill} component={Link} to={skillPath(row.skill)} variant="outlined" className="pg-skill" data-skill={row.skill}>
              <span className="pg-skill-title"><Icon weight="duotone" size={20} aria-hidden />{skillName(row.skill)}</span>
              {resultSummary(row)}
              <span>{digits(row.count)} {c.attempts}</span>
            </Button>;
          })}</div>
        </section>
        <div className="pg-top pg-bottom">
          <Paper className="pg-card" variant="outlined"><h3><CalendarDays size={18} aria-hidden />{c.week}</h3>
            <ol className="pg-days">{report.week.map((day) => <li key={day.day} data-active={day.count > 0}>
              <time dateTime={day.day}>{date(day.day, true)}</time><strong>{digits(day.count)}</strong>
            </li>)}</ol>
          </Paper>
          <Action report={report} description={!report.completedWork ? report.hasAssessment ? c.noPeriod : c.empty : undefined} />
        </div>
      </> : <>
        <div className="pg-top pg-detail-entry">
          <Paper className="pg-card pg-detail" variant="outlined">
            <h3>{c.latest}</h3>{resultSummary(skillData)}
            {skillData.practice?.raw != null && skillData.assessment && <p>{c.practiceResult} · {numberPair(skillData.practice.raw, skillData.practice.total)} · {date(skillData.practice.date)}</p>}
            <p>{digits(skillData.count)} {c.attempts}</p>
          </Paper>
          <Action report={report} />
        </div>
        {report.detail?.comparison && <Paper className="pg-card" variant="outlined">
          <h3>{c.compare}</h3><p>{practiceTitle(report.detail.comparison.after)}</p>
          <div className="pg-comparison">{[report.detail.comparison.before, report.detail.comparison.after].map((attempt, index) =>
            <div key={attempt.id}><span>{index ? c.recent : c.previous} · {date(attempt.date)}</span>
              <meter min={0} max={attempt.total!} value={attempt.raw!} aria-label={index ? c.recent : c.previous} />
              <strong>{numberPair(attempt.raw, attempt.total)}</strong></div>)}</div>
          <small>{c.raw}</small>
        </Paper>}
        <div className="pg-top pg-bottom">
          {report.detail?.mistake && <Paper className="pg-card" variant="outlined">
            <h3>{c.review}</h3><p>{locale === "fa" ? report.detail.mistake.typeFa : report.detail.mistake.typeEn}</p>
            {report.detail.mistake.prompt && <p dir="auto">{report.detail.mistake.prompt}</p>}
            <dl className="pg-facts"><div><dt>{c.yours}</dt><dd dir="auto">{report.detail.mistake.answer}</dd></div>
              <div><dt>{c.correct}</dt><dd dir="auto">{report.detail.mistake.correct}</dd></div></dl>
            {locale === "fa" && report.detail.mistake.explanationFa && <p>{report.detail.mistake.explanationFa}</p>}
          </Paper>}
          <Paper className="pg-card" variant="outlined"><h3>{c.history}</h3>
            {!report.detail?.history.length ? <p>{c.noPeriod}</p> : <ol className="pg-history">{report.detail.history.map((attempt) =>
              <li key={attempt.id}><strong>{practiceTitle(attempt)}</strong><span>{date(attempt.date)}</span>
                {numberPair(attempt.raw, attempt.total)}</li>)}</ol>}
            {page > 0 && <Button onClick={() => setParams({ period, page: String(page - 1) })}>{c.prior}</Button>}
            {report.detail?.hasMore && <Button onClick={() => setParams({ period, page: String(page + 1) })}>{c.more}</Button>}
          </Paper>
        </div>
      </>}
    </>}
  </section>;
}

function Action({ report, description }: { report: Report; description?: string }) {
  const { locale } = useT();
  const c = copy[locale];
  return <Paper className="pg-hero pg-action" variant="outlined">
    <div><h3>{c.next}</h3>{description && <p>{description}</p>}
      <Button component={Link} to={report.action.href} variant="contained">{c[report.action.type]}</Button></div>
    <div className="pg-book" aria-hidden="true"><ArrowDownToLine weight="duotone" /></div>
  </Paper>;
}
