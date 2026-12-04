import { useEffect, useState } from "react";
import Link from "@/components/link";
import { ApiClientError, api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { useT } from "@/src/i18n";

type SkillName = "listening" | "reading" | "writing" | "speaking";
type SkillResult = { skill: SkillName; band: number | null; bandEstimate?: "unavailable" | "shown" };
type Result = { overall: number | null; skills: SkillResult[] };

function bandText(band: number | null, digits: (value: string | number) => string) {
  return band == null ? "" : digits(band.toFixed(1));
}

/** Compact read-only placement result. Absent until a saved result loads. */
export function ResultSummary({ enabled }: { enabled: boolean }) {
  const i18n = useT();
  const { t, digits } = i18n;
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    api.get<Result>("/api/placement/result").then((body) => {
      if (live) setResult(body);
    }).catch((caught) => {
      if (!live) return;
      if (caught instanceof ApiClientError && caught.status === 404) return;
      setError(errorText(caught, i18n));
    });
    return () => {
      live = false;
    };
  }, [enabled, i18n]);

  if (!enabled) return null;
  if (error) return <p className="bd-error" role="alert">{error}</p>;
  if (!result) return null;

  const shown = result.skills.filter((row) => row.bandEstimate === "shown" && row.band != null);
  const showOverall = result.skills.length === 4
    && result.skills.every((row) => row.bandEstimate === "shown" && row.band != null)
    && result.overall != null;

  return (
    <section className="bd-card" aria-labelledby="home-result-title">
      <h2 id="home-result-title" className="bd-title">{t("home.resultTitle")}</h2>
      <p className="bd-kicker">{t("result.badge")}</p>
      {showOverall ? <p className="bd-meta">{bandText(result.overall, digits)}</p> : null}
      {shown.length > 0 ? (
        <ul className="bd-hint">
          {shown.map((row) => (
            <li key={row.skill}>{t(`placement.skill.${row.skill}`)} <span className="num">{bandText(row.band, digits)}</span></li>
          ))}
        </ul>
      ) : <p className="bd-meta">{t("result.bandUnavailable")}</p>}
      <Link href="/app/placement/result" className="bd-btn bd-btn--outline">{t("home.resultLink")}</Link>
    </section>
  );
}
