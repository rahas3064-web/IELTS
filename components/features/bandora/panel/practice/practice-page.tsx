import { Alert, Button, Paper, Skeleton, Typography } from "@mui/material";
import { ArrowLeft, ArrowRight, BookOpen, Check, Clock3, Headphones, Layers, LockKeyhole, Mic, PenLine, Target } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Link from "@/components/link";
import { practiceAccessCopy } from "@/lib/practice-access-copy.js";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { useAuth } from "@/src/auth/auth-provider";
import { useT } from "@/src/i18n";
import { api, ApiClientError } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { PracticeSkillArt, practiceSkills, type PracticeSkill } from "./skill-art";
import { useFrame } from "../shell/frame-context";
import "./practice-page.css";

type SetCard = {
  id: string;
  skill: PracticeSkill;
  kind: "exam_part" | "skill_set";
  title: string;
  titleEn: string;
  partNo: number | null;
  locked: boolean;
  estMinutes: number | null;
};
type Item = { id: string; stem: { prompt: string; options?: string[] } };
type Catalog = { sets: SetCard[]; maxPart: number | null };
type CatalogState = { kind: "loading" } | { kind: "error"; cause: unknown } | { kind: "ready"; data: Catalog };
type Attempt = { id: string; set: SetCard; items: Item[]; values: Record<string, string> };
type AttemptResult = { status: string; band: number | null; raw: number | null; max: number | null };

const skillNames = {
  speaking: "Speaking", listening: "Listening", reading: "Reading", writing: "Writing",
} satisfies Record<PracticeSkill, string>;

const draftKey = "bandora.practice.reload.v1";

// Only bridge a reload in this tab. The server still authorizes each start.
function takeDraft(userId: string | undefined): Attempt | null {
  try {
    const raw = sessionStorage.getItem(draftKey);
    if (!raw) return null;
    sessionStorage.removeItem(draftKey);
    const entry = JSON.parse(raw);
    if (!userId || entry.userId !== userId || !Number.isFinite(entry.expires) || entry.expires <= Date.now()) return null;
    const draft: Attempt = entry.attempt;
    if (!draft?.set?.id || !practiceSkills.includes(draft.set.skill) || !draft.id || !Array.isArray(draft.items) || !draft.items.length ||
        !draft.items.every(item => typeof item?.id === "string" && typeof item.stem?.prompt === "string" &&
          (item.stem.options == null || (Array.isArray(item.stem.options) && item.stem.options.every(option => typeof option === "string"))) &&
          typeof (draft.values[item.id] ?? "") === "string")) return null;
    return draft;
  } catch {
    return null;
  }
}

function PracticeCenter({ userId }: { userId?: string }) {
  const { refetch } = useFrame();
  const i18n = useT();
  const { t, locale, digits } = i18n;
  const Back = locale === "fa" ? ArrowRight : ArrowLeft;
  const Next = locale === "fa" ? ArrowLeft : ArrowRight;
  const [catalog, setCatalog] = useState<CatalogState>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [params] = useSearchParams();
  const requested = practiceSkills.find((candidate) => candidate === params.get("skill")) ?? null;
  const [selected, setSelected] = useState<PracticeSkill | null>(requested);
  useEffect(() => { if (requested) setSelected(requested); }, [requested]);
  const [starting, setStarting] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<Record<string, Attempt>>({});
  const [active, setActive] = useState<string | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [operationError, setOperationError] = useState<{ text: string; upgrade: boolean } | null>(null);
  const attemptHeading = useRef<HTMLHeadingElement>(null);
  const skillPicker = useRef<HTMLFieldSetElement>(null);
  const restored = useRef(false);

  useEffect(() => {
    if (!userId || restored.current) return;
    restored.current = true;
    const draft = takeDraft(userId);
    if (draft) {
      setAttempts({ [draft.set.id]: draft });
      if (!requested) setSelected(draft.set.skill);
    }
  }, [userId]);

  useEffect(() => {
    const controller = new AbortController();
    setCatalog({ kind: "loading" });
    api.get<Catalog>("/api/practice/sets", { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setCatalog({ kind: "ready", data }); })
      .catch((cause) => { if (!controller.signal.aborted) setCatalog({ kind: "error", cause }); });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (active) attemptHeading.current?.focus();
  }, [active]);

  const data = catalog.kind === "ready" ? catalog.data : null;
  const sets = data?.sets ?? [];
  const firstAccess = practiceSkills.find((skill) => sets.some((set) => set.skill === skill && !set.locked));
  const firstPublished = practiceSkills.find((skill) => sets.some((set) => set.skill === skill));
  const skill = selected ?? firstAccess ?? firstPublished ?? "speaking";
  const SkillIcon = { speaking: Mic, listening: Headphones, reading: BookOpen, writing: PenLine }[skill];
  const displayed = sets.filter((set) => set.skill === skill);
  const attempt = active ? attempts[active] : undefined;
  const setCount = (count: number) => t(count === 1 ? "practice.center.singleSet" : "practice.center.setCount", { n: digits(count) });

  useEffect(() => {
    const draft = active ? attempts[active] : Object.values(attempts).findLast(a => a.set.skill === skill);
    if (!userId || !draft || result) return;
    const items = draft.items.map(({ id, stem: { prompt, options } }) => ({ id, stem: { prompt, options } }));
    function save() {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify({
          userId, attempt: { ...draft, items }, expires: Date.now() + 30 * 60_000,
        }));
      } catch {
        // Private browsing or quota restrictions must not prevent normal practice.
      }
    }
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [active, attempts, result, skill, userId]);

  function fail(cause: unknown) {
    setOperationError({
      text: errorText(cause, i18n),
      upgrade: cause instanceof ApiClientError && (cause.status === 402 || cause.details?.upgrade === "/app/subscription"),
    });
  }

  async function start(set: SetCard) {
    if (set.locked || starting) return;
    setStarting(set.id);
    setOperationError(null);
    setResult(null);
    try {
      const body = await api.post<{ attemptId: string; items?: Item[] }>(`/api/practice/sets/${encodeURIComponent(set.id)}/attempts`);
      const cached = attempts[set.id];
      const saved = cached?.id === body.attemptId ? cached : undefined;
      const items = body.items ?? saved?.items;
      if (!items?.length) {
        setAttempts(current => Object.fromEntries(Object.entries(current).filter(([id]) => id !== set.id)));
        setOperationError({ text: t("practice.center.itemsUnavailable"), upgrade: false });
        return;
      }
      setAttempts((current) => ({ ...current, [set.id]: { id: body.attemptId, set, items, values: saved?.values ?? {} } }));
      setActive(set.id);
    } catch (cause) {
      fail(cause);
    } finally {
      setStarting(null);
    }
  }

  function answer(setId: string, itemId: string, value: string) {
    setAttempts((current) => ({
      ...current,
      [setId]: { ...current[setId], values: { ...current[setId].values, [itemId]: value } },
    }));
  }

  async function submit() {
    if (!active || !attempt || submitting || result) return;
    setSubmitting(true);
    setOperationError(null);
    try {
      const response = await api.post<AttemptResult>(`/api/practice/attempts/${encodeURIComponent(attempt.id)}/submit`, {
        answers: attempt.items.map((item) => ({ itemId: item.id, value: attempt.values[item.id] ?? "" })),
      });
      setResult(response);
      void refetch();
    } catch (cause) {
      fail(cause);
    } finally {
      setSubmitting(false);
    }
  }

  function backToCatalog() {
    if (active && result) {
      const completed = active;
      setAttempts((current) => Object.fromEntries(Object.entries(current).filter(([id]) => id !== completed)));
    }
    setActive(null);
    setResult(null);
    setOperationError(null);
    requestAnimationFrame(() => skillPicker.current?.querySelector<HTMLInputElement>("input:checked")?.focus());
  }

  function title(set: SetCard) {
    return locale === "en" ? set.titleEn || set.title : set.title;
  }

  const operationAlert = operationError && (
    <Alert severity="error" role="alert" action={operationError.upgrade && <Button component={Link} href="/app/subscription">{t("practice.upgrade")}</Button>}>
      {operationError.text}
    </Alert>
  );

  if (attempt) {
    return (
      <section className="vr-practice vr-practice-attempt" aria-labelledby="vr-practice-attempt-title">
        <Button className="vr-practice-back" startIcon={<Back size={18} />} onClick={backToCatalog} disabled={submitting}>{t("practice.center.back")}</Button>
        <Paper variant="outlined" className="vr-practice-attempt-paper">
          <Typography component="h2" variant="h2" id="vr-practice-attempt-title" ref={attemptHeading} tabIndex={-1}><bdi>{title(attempt.set)}</bdi></Typography>
          {operationAlert}
          {result && <Alert severity={result.status === "scored" && result.band != null ? "success" : "info"} role="status">
            {result.status !== "scored" || result.band == null ? t("practice.noScore") :
              <>{t("practice.estimate")} <bdi dir="ltr">{digits(result.band)}</bdi>
                {result.raw != null && result.max != null && <> <bdi dir="ltr">({digits(result.raw)}/{digits(result.max)})</bdi></>}
              </>}
          </Alert>}
          {attempt.items.map((item) => (
            <label key={item.id} className="bd-field vr-practice-question">
              <Typography variant="assessment" component="span" dir="auto">{item.stem.prompt}</Typography>
              {item.stem.options ? (
                <select className="bd-input" dir="auto" disabled={submitting || !!result} value={attempt.values[item.id] ?? ""} onChange={(event) => answer(attempt.set.id, item.id, event.target.value)}>
                  <option value="" />
                  {item.stem.options.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : (
                <textarea className="bd-input" dir="auto" disabled={submitting || !!result} value={attempt.values[item.id] ?? ""} onChange={(event) => answer(attempt.set.id, item.id, event.target.value)} />
              )}
            </label>
          ))}
          {!result && <Button type="button" variant="contained" loading={submitting} onClick={() => void submit()}>{t("practice.submit")}</Button>}
        </Paper>
      </section>
    );
  }

  return (
    <section className="vr-practice" aria-labelledby="vr-practice-title">
      <header className="vr-practice-heading">
        <Typography id="vr-practice-title" component="h2" variant="display"><Target aria-hidden="true" />{t("practice.center.title")}</Typography>
        <Typography component="p">{t("practice.center.description")}</Typography>
      </header>

      <fieldset className="vr-practice-picker" ref={skillPicker}>
        <legend className="bd-sr">{t("practice.center.choose")}</legend>
        <div className="vr-practice-skills">
          {practiceSkills.map((entry) => {
            const published = sets.filter((set) => set.skill === entry);
            const availability = data && (published.length ? setCount(published.length) : t("practice.center.unavailableLabel"));
            return (
              <label className="vr-practice-skill" key={entry} data-selected={entry === skill}>
                <input className="bd-sr" type="radio" name="practice-skill" value={entry} checked={entry === skill}
                  aria-labelledby={`practice-label-${entry}`}
                  aria-describedby={availability ? `practice-count-${entry}` : undefined}
                  onChange={() => { setSelected(entry); setOperationError(null); }} />
                <span className="vr-practice-check" aria-hidden="true">{entry === skill && <Check size={15} strokeWidth={2.5} />}</span>
                <PracticeSkillArt skill={entry} />
                <span className="vr-practice-skill-label" id={`practice-label-${entry}`}>
                  <span className="vr-practice-skill-en" lang="en" dir="ltr">{skillNames[entry]}</span>
                  {locale === "fa" && <span className="vr-practice-skill-fa">{t(`practice.center.skill.${entry}`)}</span>}
                </span>
                <span className="vr-practice-count" id={`practice-count-${entry}`}>{availability}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <section className="vr-practice-library" aria-labelledby="vr-practice-library-title" aria-busy={catalog.kind === "loading"}>
        <div className="vr-practice-library-heading">
          <div className="vr-practice-library-title">
            <Layers size={24} aria-hidden="true" />
            <Typography id="vr-practice-library-title" component="h3" variant="h2">
              {t("practice.center.setsFor", { skill: locale === "fa" ? t(`practice.center.skill.${skill}`) : skillNames[skill] })}
            </Typography>
          </div>
          {data && displayed.some((set) => set.locked) && <Button component={Link} href="/app/subscription" size="small">{t("practice.upgrade")}</Button>}
        </div>

        <div role="status" className="bd-sr">
          {catalog.kind === "loading" ? t("practice.center.loading") :
            data ? displayed.length ? setCount(displayed.length) :
              t(sets.length ? "practice.center.unavailable" : "practice.center.empty") : null}
        </div>
        {operationAlert}
        {catalog.kind === "loading" && <div className="vr-practice-skeleton" aria-hidden="true">
          <Skeleton variant="rounded" height={78} /><Skeleton variant="rounded" height={78} />
        </div>}
        {catalog.kind === "error" && <Alert severity="error" role="alert" action={
          <Button onClick={() => setReload((count) => count + 1)}>{t("practice.center.retry")}</Button>
        }>{errorText(catalog.cause, i18n)}</Alert>}

        {data && displayed.length === 0 && <Paper variant="outlined" className="vr-practice-empty" data-practice-state={sets.length ? "unavailable" : "empty"}>
          <SkillIcon size={24} aria-hidden="true" />
          <Typography component="p">{t(sets.length ? "practice.center.unavailable" : "practice.center.empty")}</Typography>
        </Paper>}

        {data && displayed.length > 0 && <div key={skill} className="vr-practice-collection">
          {displayed.map((set) => (
            <Paper key={set.id} component="article" variant="outlined" className="vr-practice-set" data-practice-set={set.id} data-locked={set.locked}>
              <div className="vr-practice-set-glyph" aria-hidden="true"><SkillIcon size={22} strokeWidth={1.65} /></div>
              <div className="vr-practice-set-body">
                <Typography component="h4" variant="h4"><bdi>{title(set)}</bdi></Typography>
                <div className="vr-practice-meta">
                  <span>{set.partNo == null ? t(set.kind === "exam_part" ? "practice.center.examPart" : "practice.center.skillSet") :
                    t(skill === "reading" ? "practice.center.passage" : skill === "writing" ? "practice.center.task" : "practice.part", { n: digits(set.partNo) })}</span>
                  {set.estMinutes != null && set.estMinutes > 0 && <span><Clock3 size={14} aria-hidden="true" />{t("practice.center.minutes", { n: digits(set.estMinutes) })}</span>}
                </div>
              </div>
              {set.locked ? <span className="vr-practice-lock" title={t("practice.locked")}><LockKeyhole size={15} aria-hidden="true" />{t("practice.center.lockedLabel")}</span> :
                <Button variant="contained" endIcon={<Next size={16} />} loading={starting === set.id} disabled={starting !== null}
                  aria-label={t(attempts[set.id] ? "practice.center.resumeNamed" : "practice.center.startNamed", { title: title(set) })} onClick={() => void start(set)}>
                  {t(attempts[set.id] ? "practice.center.resume" : "practice.start")}
                </Button>}
            </Paper>
          ))}
        </div>}
        {data && displayed.length > 0 && <Typography component="p" className="vr-practice-entitlement">{practiceAccessCopy(data.maxPart)[locale]}</Typography>}
      </section>
    </section>
  );
}

export function PracticePage() {
  const userId = useAuth().me?.user.id;
  return <BandoraThemeProvider><PracticeCenter key={userId} userId={userId} /></BandoraThemeProvider>;
}
