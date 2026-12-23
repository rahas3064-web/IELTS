import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Link from "@/components/link";
import { api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { formatClock, useT } from "@/src/i18n";
import { BdIcon } from "@/components/features/bandora/panel/icons/bd-icon";
import { useRecorder } from "@/components/features/bandora/panel/speaking/use-recorder";
import "./placement-refinement.css";

type SkillName = "listening" | "reading" | "writing" | "speaking";
type Mode = "quick" | "full";
type Skill = {
  skill: SkillName;
  status: string;
  timeLimitSec: number;
  deadlineAt: string | null;
  audioStarted: boolean;
};
type Stem = { prompt?: string; promptEn?: string; script?: string; passage?: string; options?: string[]; cue?: string };
type Item = { id: string; stem: Stem; audioId: string | null; savedValue?: string };

const ORDER: SkillName[] = ["listening", "reading", "writing", "speaking"];
const WAVE = [8, 16, 22, 12, 26, 14, 20, 10, 18, 24, 12, 8];

function wordsIn(text: string) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function PlayOnce({
  src,
  script,
  locked,
  onPlay,
}: {
  src: string | null;
  script?: string;
  locked: boolean;
  onPlay: () => void;
}) {
  const { t, locale } = useT();
  const audio = useRef<HTMLAudioElement>(null);
  const [open, setOpen] = useState(false);
  function play() {
    if (locked || open) return;
    setOpen(true);
    onPlay();
    void audio.current?.play().catch(() => undefined);
  }
  return (
    <div className="bd-player">
      <div className="bd-wave" aria-hidden="true">
        {WAVE.map((height, index) => <i key={index} style={{ height }} />)}
      </div>
      {src ? <audio ref={audio} src={src} preload="auto" /> : <p className="bd-test__meta">{locale === "fa" ? "فایل صوتی این سؤال در دسترس نیست؛ می‌توانی متن جایگزین را بخوانی. این فعالیت ارزیابی شنیداری معتبر محسوب نمی‌شود." : "Audio is unavailable for this item. You can read the substitute text; this is not a validated listening assessment."}</p>}
      {open && !src && script ? <p className="bd-test__en">{script}</p> : null}
      <button type="button" className="bd-btn bd-btn--solid bd-btn--block" disabled={locked || open} onClick={play}>
        <BdIcon name="play-once" size={22} />
        {src ? (locked || open ? t("placement.played") : t("placement.playOnce")) : (locked || open ? (locale === "fa" ? "متن نمایش داده شد" : "Text shown") : (locale === "fa" ? "نمایش متن جایگزین" : "Show substitute text"))}
      </button>
    </div>
  );
}

function SpeakBox({ mode, cue }: { mode: Mode | null; cue?: string }) {
  const { t, n, locale } = useT();
  const full = mode !== "quick";
  const [prep, setPrep] = useState(full ? 60 : 0);
  const recorder = useRecorder(full ? 2 : 1);
  const recording = recorder.phase === "recording";
  const ready = recorder.phase === "ready" && Boolean(recorder.blob?.size);
  useEffect(() => {
    if (prep <= 0) return undefined;
    const id = window.setTimeout(() => setPrep((left) => left - 1), 1000);
    return () => window.clearTimeout(id);
  }, [prep]);
  return (
    <div className="bd-stack rd-placement-speaking">
      {full && cue ? <p className="bd-cue" dir="ltr" lang="en">{cue}</p> : null}
      <p className="bd-test__meta">{full ? (prep > 0 ? t("placement.cuePrep") : t("placement.cueTalk")) : t("placement.quickSpeak")}</p>
      <p className="rd-speech-notice">{locale === "fa" ? "ضبط صدا برای مرور شخصی در همین مرورگر است؛ فایل ارسال نمی‌شود و فعلاً نمرهٔ معتبر اسپیکینگ در دسترس نیست." : "Recording is for self-review in this browser only. Audio is not uploaded; a validated Speaking score is not available yet."}</p>
      {prep > 0 ? <p className="bd-test__clock">{n(prep)}</p> : null}
      {prep === 0 && !ready ? (
        <button type="button" className="bd-btn bd-btn--outline rd-mic"
          aria-label={t(recording ? "speaking.record.stop" : "speaking.record.start")}
          onClick={() => void (recording ? recorder.stop() : recorder.start())}>
          <BdIcon name="mic" size={22} />
          {t(recording ? "speaking.record.stop" : "speaking.record.start")}
        </button>
      ) : null}
      {recording && <p role="status">{locale === "fa" ? "در حال ضبط" : "Recording"} · {n(recorder.elapsed)} {locale === "fa" ? "ثانیه" : "sec"}</p>}
      {ready && recorder.audioUrl && (
        <div className="bd-stack">
          <audio controls src={recorder.audioUrl} aria-label={locale === "fa" ? "پخش صدای ضبط‌شده" : "Play back your recording"} />
          <button type="button" className="bd-btn bd-btn--outline" onClick={recorder.discard}>{locale === "fa" ? "ضبط دوباره" : "Record again"}</button>
        </div>
      )}
      {["denied","unsupported","error"].includes(recorder.phase) && <p role="alert" className="bd-test__meta">{locale === "fa" ? "میکروفون در دسترس نیست. می‌توانی بدون نمره ادامه بدهی." : "Microphone unavailable. You can continue without a score."}</p>}
    </div>
  );
}

/** `/app/placement`: one skill at a time, Quick or Full clocks, play-once listening. */
export function PlacementPage() {
  const i18n = useT();
  const { t, digits, locale } = i18n;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requested = params.get("mode") === "quick" || params.get("mode") === "full" ? params.get("mode") as Mode : null;
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode | null>(requested);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [active, setActive] = useState<SkillName | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [deadline, setDeadline] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const [played, setPlayed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const booted = useRef(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const failedSaves = useRef(new Set<string>());
  const [saving, setSaving] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  async function refresh(id: string) {
    const body = await api.get<{ skills: Skill[]; mode: Mode | null }>(`/api/placement/attempts/${id}`);
    setSkills(body.skills);
    if (body.mode) setMode(body.mode);
    return body.skills;
  }

  async function openSkill(id: string, skill: SkillName, known?: Skill) {
    const started = await api.post<{ deadlineAt: string }>(`/api/placement/attempts/${id}/skills/${skill}/start`);
    const body = await api.get<{ items: Item[] }>(`/api/placement/attempts/${id}/skills/${skill}`);
    setActive(skill);
    setItems(body.items);
    setPlayed(Boolean(known?.audioStarted));
    setValues(Object.fromEntries(body.items.map((item) => [item.id, item.savedValue ?? ""])));
    setDeadline(new Date(known?.deadlineAt ?? started.deadlineAt).getTime());
  }

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void (async () => {
      try {
        const current = await api.get<{ attempt: { id: string } | null }>("/api/placement/current");
        const created = current.attempt
          ? { attemptId: current.attempt.id }
          : await api.post<{ attemptId: string }>("/api/placement/attempts", requested ? { mode: requested } : {});
        setAttemptId(created.attemptId);
        const rows = await refresh(created.attemptId);
        const open = rows.find((row) => row.status === "in_progress");
        const next = open ?? rows.find((row) => row.status !== "completed");
        if (next) await openSkill(created.attemptId, next.skill, next.status === "in_progress" ? next : undefined);
      } catch (caught) {
        setError(errorText(caught, i18n));
      }
    })();
  }, [i18n, requested]);

  useEffect(() => {
    if (!deadline) return undefined;
    const tick = () => setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadline]);

  async function save(itemId: string, value: string) {
    if (!attemptId || !active) return;
    setValues((current) => ({ ...current, [itemId]: value }));
    setSaving((count) => count + 1);
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        await api.put(`/api/placement/attempts/${attemptId}/skills/${active}/answers`, { itemId, value });
        failedSaves.current.delete(itemId);
      } catch (caught) {
        failedSaves.current.add(itemId);
        setError(errorText(caught, i18n));
      } finally {
        setSaving((count) => count - 1);
      }
    });
    await saveQueue.current;
  }

  async function playAudio() {
    if (!attemptId || played) return;
    setPlayed(true);
    await api.post(`/api/placement/attempts/${attemptId}/listening/audio`);
  }

  async function complete() {
    if (!attemptId || !active || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await saveQueue.current;
      if (failedSaves.current.size > 0) {
        setError(locale === "fa" ? "بعضی پاسخ‌ها ذخیره نشده‌اند. لطفاً پاسخ‌ها را دوباره انتخاب یا ویرایش کن." : "Some answers were not saved. Select or edit them again before finishing.");
        return;
      }
      await api.post(`/api/placement/attempts/${attemptId}/skills/${active}/complete`);
      const rows = await refresh(attemptId);
      const next = ORDER.map((skill) => rows.find((row) => row.skill === skill)).find((row) => row && row.status !== "completed");
      if (!next) {
        setActive(null);
        setItems([]);
        setDeadline(null);
        setLeft(0);
        return;
      }
      await openSkill(attemptId, next.skill);
    } catch (caught) {
      setError(errorText(caught, i18n));
    } finally { setSubmitting(false); }
  }

  const index = Math.max(0, ORDER.indexOf(active ?? "listening"));
  const done = skills.filter((row) => row.status === "completed").length;
  const finished = !active && skills.length > 0 && done === skills.length;
  const clip = items.find((row) => row.audioId) ?? items[0];

  return (
    <section className="bd-test">
      <header className="bd-test__bar">
        <button type="button" className="bd-test__close" aria-label={t("placement.close")} onClick={() => navigate("/app")}>
          <BdIcon name="close" />
        </button>
        <h2 className="bd-test__skill">{finished ? (locale === "fa" ? "تعیین سطح به پایان رسید" : "Assessment finished") : active ? t(`placement.skill.${active}`) : t("placementIntro.title")}</h2>
        {!finished && <p className="bd-test__clock" role="timer">{formatClock(left, i18n.locale)}</p>}
      </header>
      <div className="bd-test__track" role="progressbar" aria-label={t("nav.placement")} aria-valuemin={0} aria-valuemax={ORDER.length} aria-valuenow={done}>
        <div className="bd-test__fill" style={{ width: `${(done / ORDER.length) * 100}%` }} />
      </div>
      {finished ? <p className="bd-test__meta">{locale === "fa" ? "نتیجهٔ ثبت‌شده آمادهٔ مشاهده است." : "Your recorded results are ready to view."}</p> : active && <p className="bd-test__meta">{t("placement.progress", { n: index + 1, total: ORDER.length })}</p>}
      {error ? <p className="bd-error" role="alert">{error}</p> : null}
      {active === "listening" && items.length ? (
        <article className="bd-card bd-test__card">
          <PlayOnce src={clip?.audioId ? `/api/media/${clip.audioId}` : null} script={items.find((row) => row.stem.script)?.stem.script} locked={played} onPlay={() => void playAudio()} />
        </article>
      ) : null}
      {items.map((item) => (
        <article key={item.id} className="bd-card bd-test__card">
          {item.stem.passage ? <p dir="auto">{item.stem.passage}</p> : null}
          {item.stem.promptEn ? <p className="bd-test__en" dir="ltr" lang="en">{item.stem.promptEn}</p> : item.stem.prompt ? <p dir="auto">{item.stem.prompt}</p> : null}
          {active === "writing" ? <p className="bd-test__meta">{mode === "quick" ? t("placement.writingQuick") : t("placement.writingFull")}</p> : null}
          {item.stem.options ? (
            <div className="bd-choices" role="radiogroup" aria-label={item.stem.promptEn || item.stem.prompt || t("nav.placement")}>
              {item.stem.options.map((option) => (
                <label key={option} className="bd-choice">
                  <input type="radio" className="bd-sr" name={item.id} checked={values[item.id] === option} onChange={() => void save(item.id, option)} />
                  <span className="bd-choice__title" dir="ltr">{option}</span>
                </label>
              ))}
            </div>
          ) : null}
          {active === "writing" ? (
            <>
              <textarea className="bd-input" dir="ltr" lang="en" aria-label={item.stem.promptEn || item.stem.prompt || t("placement.skill.writing")} value={values[item.id] ?? ""} onChange={(event) => void save(item.id, event.target.value)} />
              <p className="bd-test__meta">{t("placement.words", { n: digits(wordsIn(values[item.id] ?? "")) })}</p>
            </>
          ) : null}
          {active === "speaking" ? <SpeakBox mode={mode} cue={item.stem.cue} /> : null}
        </article>
      ))}
      {finished && attemptId ? <Link href="/app/placement/result" className="bd-btn bd-btn--solid bd-btn--block">{t("placement.seeResult")}</Link> : null}
      {active ? (
        <button type="button" className="bd-btn bd-btn--solid bd-btn--block" disabled={submitting || saving > 0} onClick={() => void complete()}>
          {submitting || saving > 0 ? t("common.saving") : t("placement.finishSkill")}
        </button>
      ) : null}
    </section>
  );
}
