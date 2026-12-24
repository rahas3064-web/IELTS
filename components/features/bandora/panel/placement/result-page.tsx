import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Paper } from "@mui/material";
import { BookOpen, CalendarDays, FileText, Headphones, Mic, PenLine } from "lucide-react";
import Link from "@/components/link";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { api, ApiClientError } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { useT } from "@/src/i18n";
import { CardSkeleton } from "@/components/features/bandora/panel/ui/states";
import { placementExamDate, preparePlacementReport, type PlacementReport } from "./result-model";
import "./placement-report.css";

const words = {
  fa: {
    title: "گزارش تعیین‌سطح", initial: "نتیجهٔ اولیه آماده است",
    missingOverall: "تخمین نمرهٔ کلی برای این گزارش در دسترس نیست.",
    initialNote: "برای تخمین نمرهٔ کلی به ارزیابی معتبر هر چهار مهارت نیاز داریم.",
    estimate: "نمرهٔ کلی تخمینی", estimateNote: "این برآورد آموزشی است و نمرهٔ رسمی آیلتس محسوب نمی‌شود.",
    targetPanel: "هدف و تاریخ آزمون", target: "نمرهٔ هدف", date: "تاریخ آزمون",
    unsaved: "ثبت نشده", today: "امروز", remaining: "روز مانده", past: "تاریخ آزمون گذشته است.",
    gap: "فاصله تا هدف", above: "بالاتر از هدف", aligned: "هم‌سطح با هدف",
    scores: "نتیجهٔ مهارت‌ها", raw: "نمرهٔ خام", of: "از", band: "نمرهٔ تخمینی", unavailable: "تخمین در دسترس نیست",
    evidence: "برای ارزیابی کامل", missingNote: "برای این مهارت‌ها تخمین قابل ارائه در گزارش موجود نیست:",
    completeEvidence: "برآورد هر چهار مهارت در گزارش موجود است.",
    strength: "نقاط قوت نسبی", needs: "مهارت‌های نیازمند تمرین بیشتر",
    next: "قدم بعدی", initialPlan: "ساخت برنامهٔ اولیه", plan: "به‌روزرسانی برنامه",
    initialPlanNote: "با نتیجهٔ موجود برنامهٔ اولیه‌ات را بساز.",
    planNote: "برنامهٔ مطالعه‌ات را بر اساس این نتیجه به‌روزرسانی کن.",
    dashboard: "بازگشت به داشبورد", start: "رفتن به تعیین‌سطح",
  },
  en: {
    title: "Placement report", initial: "Your preliminary result is ready",
    missingOverall: "An overall estimate is unavailable for this report.",
    initialNote: "An overall estimate needs valid evidence from all four skills.",
    estimate: "Estimated overall band", estimateNote: "This is an educational estimate, not an official IELTS score.",
    targetPanel: "Target and test date", target: "Target band", date: "Test date",
    unsaved: "Not set", today: "Today", remaining: "days remaining", past: "The test date has passed.",
    gap: "Gap to target", above: "Above target", aligned: "Matches your target",
    scores: "Skill results", raw: "Raw score", of: "of", band: "Estimated band", unavailable: "Estimate unavailable",
    evidence: "For a complete assessment", missingNote: "This report has no supported estimate for:",
    completeEvidence: "The report includes estimates for all four skills.",
    strength: "Relative strengths", needs: "Skills to practise further",
    next: "Next step", initialPlan: "Create an initial plan", plan: "Update my study plan",
    initialPlanNote: "Use the available result to start your study plan.",
    planNote: "Use this result to update your study plan.",
    dashboard: "Back to dashboard", start: "Go to placement",
  },
} as const;

const icons = { listening: Headphones, reading: BookOpen, writing: PenLine, speaking: Mic };
type Load = { kind: "loading" } | { kind: "missing" } | { kind: "error"; error: unknown } | { kind: "ready"; data: PlacementReport };

export function PlacementResultPage() {
  return <BandoraThemeProvider><PlacementReportBody /></BandoraThemeProvider>;
}

function PlacementReportBody() {
  const i18n = useT();
  const { t, n, locale } = i18n;
  const c = words[locale];
  const navigate = useNavigate();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [revision, setRevision] = useState(0);
  const [planError, setPlanError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const planPending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ kind: "loading" });
    api.get<PlacementReport>("/api/placement/result?view=report", { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setLoad({ kind: "ready", data });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setLoad(
        error instanceof ApiClientError && error.status === 404 ? { kind: "missing" } : { kind: "error", error },
      );
    });
    return () => controller.abort();
  }, [revision]);

  async function savePlan() {
    if (planPending.current) return;
    planPending.current = true;
    setBusy(true);
    setPlanError(null);
    try {
      await api.post("/api/placement/plan");
      navigate("/app/plan");
    } catch (error) {
      setPlanError(error);
    } finally {
      planPending.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="placement-report" aria-labelledby="placement-report-title">
      <h2 id="placement-report-title" className="placement-report__title">{c.title}</h2>
      {load.kind === "loading" ? <CardSkeleton /> : null}
      {load.kind === "error" ? (
        <Alert severity="error" action={<Button onClick={() => setRevision((value) => value + 1)}>{t("state.retry")}</Button>}>
          {errorText(load.error, i18n)}
        </Alert>
      ) : null}
      {load.kind === "missing" ? (
        <Paper variant="outlined" className="placement-report__card">
          <p>{t("result.empty")}</p>
          <Button className="placement-report__action" component={Link} href="/app/placement/intro" variant="contained">{c.start}</Button>
        </Paper>
      ) : null}
      {load.kind === "ready" ? (
        <ReportCards data={load.data} busy={busy} onSave={() => void savePlan()}
          planError={planError ? errorText(planError, i18n) : null} />
      ) : null}
    </section>
  );
}

function ReportCards({ data, busy, onSave, planError }: {
  data: PlacementReport;
  busy: boolean;
  onSave: () => void;
  planError: string | null;
}) {
  const { t, n, locale } = useT();
  const c = words[locale];
  const report = preparePlacementReport(data);
  const when = placementExamDate(data.examDate, locale);
  const band = new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const formatBand = (value: number) => band.format(value);
  const list = (items: string[]) => new Intl.ListFormat(locale).format(items);
  const complete = report.overall != null;
  const strengths = complete ? report.skills.filter((row) => row.note === "strength").map((row) => t("placement.skill." + row.skill)) : [];
  const needs = complete ? report.skills.filter((row) => row.note === "weak").map((row) => t("placement.skill." + row.skill)) : [];
  const days = when && data.daysLeft != null && Number.isInteger(data.daysLeft)
    ? data.daysLeft === 0 ? c.today : data.daysLeft < 0 ? c.past
      : locale === "fa" ? n(data.daysLeft) + " " + c.remaining : n(data.daysLeft) + (data.daysLeft === 1 ? " day remaining" : " " + c.remaining)
    : null;

  return (
    <>
      <div className="placement-report__summary">
        <Paper component="section" className="placement-report__hero" elevation={0} aria-labelledby="placement-estimate-title">
          <FileText size={22} strokeWidth={1.6} aria-hidden />
          <h3 id="placement-estimate-title">{complete ? c.estimate : c.initial}</h3>
          {report.overall !== null ? <strong className="placement-report__overall">{formatBand(report.overall)}</strong> : null}
          <p>{complete ? c.estimateNote : report.missing.length ? c.initialNote : c.missingOverall}</p>
        </Paper>
        <Paper component="section" variant="outlined" className="placement-report__card" aria-labelledby="placement-target-title">
          <h3 id="placement-target-title"><CalendarDays size={18} strokeWidth={1.6} aria-hidden />{c.targetPanel}</h3>
          <dl className="placement-report__facts">
            <div><dt>{c.target}</dt><dd>{report.target != null ? <strong>{formatBand(report.target)}</strong> : c.unsaved}</dd></div>
            <div><dt>{c.date}</dt><dd>{when ? <time dateTime={data.examDate ?? undefined}>{when}</time> : c.unsaved}{days ? <small>{days}</small> : null}</dd></div>
            {report.gap != null ? <div><dt>{report.gap < 0 ? c.above : c.gap}</dt><dd>{report.gap === 0 ? c.aligned : formatBand(Math.abs(report.gap))}</dd></div> : null}
          </dl>
        </Paper>
      </div>
      <ul className="placement-report__skills" aria-label={c.scores}>
        {report.skills.map(({ skill, counts, band: score }) => {
          const Icon = icons[skill];
          return (
            <Paper key={skill} component="li" variant="outlined" className="placement-report__card placement-report__skill">
              <h3><span className="placement-report__icon"><Icon size={18} strokeWidth={1.65} aria-hidden /></span>{t("placement.skill." + skill)}</h3>
              <div className="placement-report__metric">
                {score != null ? <><span>{c.band}</span><strong>{formatBand(score)}</strong></> : null}
                {counts ? <><span>{c.raw}</span><strong>{n(counts.raw)} <small>{c.of}</small> {n(counts.max)}</strong></> : null}
                {score == null && !counts ? <span className="placement-report__unavailable" aria-label={c.unavailable}>—</span> : null}
              </div>
            </Paper>
          );
        })}
      </ul>
      <div className="placement-report__lower">
        <Paper component="section" variant="outlined" className="placement-report__card" aria-labelledby="placement-evidence-title">
          <h3 id="placement-evidence-title">{c.evidence}</h3>
          {report.missing.length ? (
            <p>{c.missingNote} <strong>{list(report.missing.map((skill) => t("placement.skill." + skill)))}</strong></p>
          ) : <p>{c.completeEvidence}</p>}
          {strengths.length ? <p><strong>{c.strength}</strong> · {list(strengths)}</p> : null}
          {needs.length ? <p><strong>{c.needs}</strong> · {list(needs)}</p> : null}
        </Paper>
        <Paper component="section" variant="outlined" className="placement-report__card" aria-labelledby="placement-next-title">
          <h3 id="placement-next-title">{c.next}</h3>
          <p>{complete ? c.planNote : c.initialPlanNote}</p>
          {planError ? <Alert severity="error" role="alert">{planError}</Alert> : null}
          <div className="placement-report__buttons">
            <Button className="placement-report__action" variant="contained" disabled={busy} onClick={onSave}>
              {busy ? t("common.saving") : complete ? c.plan : c.initialPlan}
            </Button>
            <Button className="placement-report__back" component={Link} href="/app">{c.dashboard}</Button>
          </div>
        </Paper>
      </div>
    </>
  );
}
