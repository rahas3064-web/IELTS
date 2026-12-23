import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Link from "@/components/link";
import { api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { useT } from "@/src/i18n";
import "./placement-refinement.css";

type SkillName = "listening" | "reading" | "writing" | "speaking";
type SkillResult = {
  skill: SkillName;
  band: number | null;
  bandEstimate?: "unavailable" | "shown";
  correctCount?: number | null;
  rawScore?: number | null;
  maxScore?: number | null;
  note: "strength" | "weak" | "steady" | "missing";
};
type Result = {
  overall: number | null;
  target: number | null;
  gap: number | null;
  examDate: string | null;
  daysLeft: number | null;
  skills: SkillResult[];
};

function bandText(band: number | null, digits: (value: string | number) => string) {
  return band == null ? "—" : digits(band.toFixed(1));
}

/** `/app/placement/result`: estimate only. Opening this page does not write the plan. */
export function PlacementResultPage() {
  const i18n = useT();
  const { t, digits, locale } = i18n;
  const navigate = useNavigate();
  const [result, setResult] = useState<Result | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.get<Result>("/api/placement/result").then(setResult).catch((caught) => {
      if (caught && typeof caught === "object" && "status" in caught && caught.status === 404) setMissing(true);
      else setError(errorText(caught, i18n));
    });
  }, [i18n]);

  async function updatePlan() {
    setBusy(true);
    setError(null);
    try {
      await api.post("/api/placement/plan");
      navigate("/app/plan");
    } catch (caught) {
      setError(errorText(caught, i18n));
    } finally {
      setBusy(false);
    }
  }

  if (missing) return <p className="bd-test__meta">{t("result.empty")}</p>;
  if (!result) return error ? <p className="bd-error" role="alert">{error}</p> : null;

  const rest = result.gap == null || result.target == null
    ? t("result.gapUnknown")
    : result.gap <= 0
      ? t("result.gapMet")
      : result.gap === 1
        ? t("result.gapOne")
        : result.gap === 0.5
          ? t("result.gapHalf")
          : t("result.gapMore", { n: digits(result.gap.toFixed(1)) });
  const when = result.examDate
    ? new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-GB", { timeZone: "Asia/Tehran", dateStyle: "medium" }).format(new Date(`${result.examDate}T12:00:00+03:30`))
    : t("result.dateUnknown");
  const left = result.daysLeft == null ? "" : result.daysLeft < 0 ? t("result.daysPast") : t("result.days", { n: digits(result.daysLeft) });
  const named = (note: SkillResult["note"]) => result.skills.filter((row) => row.note === note && row.bandEstimate !== "unavailable");
  const showOverall = result.skills.length === 4
    && result.skills.every((row) => row.bandEstimate === "shown" && row.band != null)
    && result.overall != null;

  return (
    <section className="bd-result rd-result" aria-labelledby="rd-result-title">
      <header className="rd-result-summary bd-card">
        <p className="bd-result__badge">{t("result.badge")}</p>
        <h2 id="rd-result-title">{showOverall ? (locale === "fa" ? "نتیجهٔ تعیین سطح" : "Your placement result") : (locale === "fa" ? "نتیجهٔ تعیین سطح کامل نیست" : "Your placement result is incomplete")}</h2>
        <p>{showOverall ? (locale === "fa" ? "این نمره یک تخمین آموزشی است، نه نتیجهٔ رسمی آیلتس." : "This is an educational estimate, not an official IELTS result.") : (locale === "fa" ? "فقط نتایجی را می‌بینی که دادهٔ کافی دارند. هنوز نمی‌توانیم نمرهٔ کلی یا آمادگی آزمون را مشخص کنیم." : "Only supported results are shown. There is not enough evidence for an overall band or exam readiness.")}</p>
        {result.target != null && <p className="rd-result-target">{locale === "fa" ? "نمرهٔ هدف: " : "Target band: "}<bdi>{digits(result.target.toFixed(1))}</bdi></p>}
      </header>
      {showOverall ? <p className="bd-result__overall">{bandText(result.overall, digits)}</p> : null}
      <ul className="bd-result__skills">
        {result.skills.map((row) => (
          <li key={row.skill}>
            <span className="bd-result__name">{t("placement.skill." + row.skill)} {locale === "fa" && <span className="bd-result__en" lang="en">{t("result.skill." + row.skill)}</span>}</span>
            {row.bandEstimate === "unavailable" ? (
              <>
                <span className="bd-result__band">{t("result.bandUnavailable")}</span>
                {row.correctCount != null && row.rawScore != null && row.maxScore != null && (
                  <span className="bd-result__note">{t("result.rawLine", { correct: row.correctCount, raw: row.rawScore, max: row.maxScore })}</span>
                )}
              </>
            ) : (
              <>
                <span className="bd-result__band">{row.band == null ? (locale === "fa" ? "ارزیابی نشده" : "Not assessed") : bandText(row.band, digits)}</span>
                {row.band != null && <span className="bd-result__track"><i style={{ width: (row.band / 9) * 100 + "%" }} /></span>}
                {row.band != null && <span className="bd-result__note">{t("result.note." + row.note)}</span>}
              </>
            )}
          </li>
        ))}
      </ul>
      {showOverall ? <p className="bd-result__gap">{result.target == null ? rest : t("result.gap", { target: digits(result.target.toFixed(1)), rest })}</p> : null}
      {result.examDate && <p className="bd-test__meta">{when}{left ? " · " + left : ""}</p>}
      {result.skills.some((row) => row.band != null) && (
        <div className="rd-result-evidence bd-card">
          <p className="bd-test__meta">{t("result.strengths")}: {named("strength").map((row) => t("placement.skill." + row.skill)).join(locale === "fa" ? "، " : ", ") || "—"}</p>
          <p className="bd-test__meta">{t("result.weaknesses")}: {named("weak").map((row) => t("placement.skill." + row.skill)).join(locale === "fa" ? "، " : ", ") || "—"}</p>
          {result.skills.some((row) => (row.skill === "speaking" || row.skill === "writing") && row.band != null) && <p className="bd-test__meta">{t("result.notes")}: {t("placement.skill.writing")} {bandText(result.skills.find((row) => row.skill === "writing")?.band ?? null, digits)} · {t("placement.skill.speaking")} {bandText(result.skills.find((row) => row.skill === "speaking")?.band ?? null, digits)}</p>}
        </div>
      )}
      <div className="rd-result-actions bd-card">
        {!showOverall && <p>{locale === "fa" ? "می‌توانی یک برنامهٔ اولیه بسازی و تمرین را شروع کنی؛ این برنامه جای ارزیابی کامل را نمی‌گیرد." : "You can start with an initial study plan, but it does not replace a complete assessment."}</p>}
        {error ? <p className="bd-error" role="alert">{error}</p> : null}
        <button type="button" className="bd-btn bd-btn--solid bd-btn--block" disabled={busy} onClick={() => void updatePlan()}>{showOverall ? t("result.update") : (locale === "fa" ? "ساخت برنامهٔ اولیه" : "Create initial study plan")}</button>
        <Link href="/app" className="bd-btn bd-btn--outline bd-btn--block">{locale === "fa" ? "بازگشت به داشبورد" : "Back to dashboard"}</Link>
      </div>
    </section>
  );
}
