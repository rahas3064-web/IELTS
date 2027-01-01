import { Wordmark } from "@/components/features/bandora/wordmark";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Radio } from "@mui/material";
import { Check, Circle, Clock as Clock3, X } from "@/src/design-system/icons/phosphor";
import Link from "@/components/link";
import { api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { formatClock, useT } from "@/src/i18n";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { createAnswerQueue, countWords, type Answer } from "./placement-answers";
import { playerCopy } from "./placement-player-copy";
import { PlacementListening, PlacementSpeaking } from "./placement-player-media";
import "./placement-player.css";

type SkillName = "listening" | "reading" | "writing" | "speaking";
type Mode = "quick" | "full";
type Skill = { skill: SkillName; status: string; deadlineAt: string | null; audioStarted: boolean };
type Item = { id: string; stem: { prompt?: string; promptEn?: string; script?: string; passage?: string; options?: string[]; cue?: string; libraryTable?: boolean }; audioId: string | null; savedValue?: string };
type Section = { attemptId: string; active: SkillName; mode: Mode | null; items: Item[]; deadline: number; audioStarted: boolean };
const order: SkillName[] = ["listening", "reading", "writing", "speaking"];
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function PlacementPage() {
  return <div className="bd-learner" data-palette="cool"><BandoraThemeProvider><PlacementPlayer /></BandoraThemeProvider></div>;
}

function PlacementPlayer() {
  const i18n = useT();
  const { t, locale, digits } = i18n;
  const c = playerCopy[locale];
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const requested = params.get("mode");
  const explicit = params.get("attempt");
  const id = useRef(explicit && uuid.test(explicit) ? explicit : null);
  const started = useRef(false);
  const working = useRef(false);
  const questionTitle = useRef<HTMLHeadingElement>(null);
  const queue = useRef<ReturnType<typeof createAnswerQueue> | null>(null);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [section, setSection] = useState<Section | null>(null);
  const [familiarization, setFamiliarization] = useState(false);
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const [dialog, setDialog] = useState<"finish" | "exit" | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [index, setIndex] = useState(0);
  const [visited, setVisited] = useState<number[]>([0]);
  const [localClips, setLocalClips] = useState<Record<string, { hasAudio: boolean; busy: boolean }>>({});
  const [now, setNow] = useState(Date.now);
  const [audioConsumed, setAudioConsumed] = useState(false);

  const localAudio = Object.values(localClips).some((clip) => clip.hasAudio || clip.busy);
  const micBusy = Object.values(localClips).some((clip) => clip.busy);
  const hasPending = Object.values(answers).some((a) => a.state === "pending");
  const hasFailed = Object.values(answers).some((a) => a.state === "failed");
  const answered = Object.values(answers).filter((a) => a.saved.trim() !== "").length;
  const remaining = section ? Math.max(0, Math.ceil((section.deadline - now) / 1000)) : null;
  const item = section?.items[index];
  const lastSkill = section?.active === "speaking";

  function route(attempt: string) { return "/api/placement/attempts/" + attempt; }

  async function load() {
    if (explicit && !id.current) throw new Error("Invalid placement reference");
    if (!id.current) {
      const current = await api.get<{ attempt: { id: string } | null }>("/api/placement/current");
      const nextId = current.attempt?.id ?? (await api.post<{ attemptId: string }>("/api/placement/attempts",
        requested === "quick" || requested === "full" ? { mode: requested } : {})).attemptId;
      id.current = nextId;
      setParams((previous) => {
        const updated = new URLSearchParams(previous);
        updated.set("attempt", nextId);
        return updated;
      }, { replace: true });
    }
    const attemptId = id.current;
    const detail = await api.get<{ skills: Skill[]; mode: Mode | null; status: string; familiarization?: boolean }>(route(attemptId));
    setFamiliarization(Boolean(detail.familiarization));
    setSkills(detail.skills);
    const open = order.map((name) => detail.skills.find((row) => row.skill === name)).find((row) => row?.status === "in_progress")
      ?? order.map((name) => detail.skills.find((row) => row.skill === name)).find((row) => row && row.status !== "completed");
    if (detail.status === "completed" || (!open && detail.skills.length && detail.skills.every((row) => row.status === "completed"))) {
      setFinished(true);
      setSection(null);
      return;
    }
    if (!open) throw new Error("Missing placement sections");
    const path = route(attemptId) + "/skills/" + open.skill;
    const started = open.deadlineAt ? { deadlineAt: open.deadlineAt } : await api.post<{ deadlineAt: string }>(path + "/start");
    const { items } = await api.get<{ items: Item[] }>(path);
    const deadline = new Date(started.deadlineAt).getTime();
    if (!Number.isFinite(deadline)) throw new Error("Invalid placement deadline");
    if (!items.length) throw new Error("Missing placement questions");
    queue.current?.close();
    const next = createAnswerQueue(Object.fromEntries(items.map((entry) => [entry.id, entry.savedValue ?? ""])),
      (itemId, value) => api.put(path + "/answers", { itemId, value }), setAnswers);
    queue.current = next;
    setAnswers(next.snapshot());
    setNow(Date.now());
    setAudioConsumed(open.audioStarted);
    setLocalClips({});
    setVisited([0]);
    setIndex(0);
    setFinished(false);
    setSection({ attemptId, active: open.skill, mode: detail.mode, items, deadline, audioStarted: open.audioStarted });
  }

  async function resume() {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setProblem(null);
    try { await load(); }
    catch (failure) { setProblem(failure); }
    finally { working.current = false; setBusy(false); }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void resume();
  // Initial route intent is consumed once. The canonical attempt URL is updated in place.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => queue.current?.close(), []);

  useEffect(() => {
    if (!section) return;
    questionTitle.current?.focus();
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [section]);

  useEffect(() => {
    if (!hasPending && !hasFailed && !localAudio) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = ""; }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasPending, hasFailed, localAudio]);

  async function beginListening() {
    if (!section || audioConsumed || busy) return false;
    try {
      const response = await api.post<{ firstPlay: boolean }>(route(section.attemptId) + "/listening/audio");
      setAudioConsumed(true);
      return response.firstPlay;
    } catch (failure) {
      // A transport failure can occur after the server has committed the play-once marker.
      setAudioConsumed(true);
      throw failure;
    }
  }

  function move(next: number) {
    if (!section || busy || micBusy || next < 0 || next >= section.items.length || next === index) return;
    queue.current?.flush();
    setIndex(next);
    setVisited((seen) => seen.includes(next) ? seen : [...seen, next]);
    requestAnimationFrame(() => questionTitle.current?.focus({ preventScroll: true }));
  }

  async function finishSection() {
    if (!section || working.current || micBusy || hasPending || hasFailed) return;
    working.current = true;
    setBusy(true);
    setProblem(null);
    setDialog(null);
    try {
      const path = route(section.attemptId);
      const latest = await api.get<{ skills: Skill[] }>(path);
      if (latest.skills.some((row) => row.skill === section.active && row.status === "in_progress")) {
        await api.post(path + "/skills/" + section.active + "/complete");
      }
      queue.current?.close();
      setSection(null);
      await load();
    } catch (failure) {
      setProblem(failure);
    } finally { working.current = false; setBusy(false); }
  }

  function exit() {
    if (busy) return;
    queue.current?.close();
    setDialog(null);
    navigate("/app", { replace: true });
  }

  function recordState(itemId: string, hasAudio: boolean, busy: boolean) {
    setLocalClips((old) => old[itemId]?.busy === busy && old[itemId]?.hasAudio === hasAudio ? old : { ...old, [itemId]: { hasAudio, busy } });
  }

  const clip = section?.items.find((entry) => entry.audioId);
  const transcript = section?.items.find((entry) => entry.stem.script)?.stem.script;
  const saveLabel = hasFailed ? c.failed : hasPending ? c.pending : answered ? c.saved : c.noAnswer;
  const selectedSkill = section?.active;
  return (
    <Box component="main" className="placement-player" sx={(theme) => ({
      "--player-bg": theme.palette.background.default, "--player-paper": theme.palette.background.paper,
      "--player-text": theme.palette.text.primary, "--player-muted": theme.palette.text.secondary,
      "--player-border": theme.palette.divider, "--player-primary": theme.palette.primary.main,
      "--player-on-primary": theme.palette.primary.contrastText,
    })}>
      <header className="placement-header">
        <div className="placement-header__inner">
          <span className="placement-wordmark" dir="ltr"><Wordmark /></span>
          <ol className="placement-skills" aria-label={familiarization ? (locale === "fa" ? "آشنایی با آزمون" : "Test familiarization") : c.title}>
            {order.map((name) => {
              const done = skills.some((skill) => skill.skill === name && skill.status === "completed");
              return <li key={name} data-active={name === selectedSkill} aria-current={name === selectedSkill ? "step" : undefined}>
                {done ? <Check size={15} aria-hidden /> : <Circle size={12} aria-hidden />}
                <span>{t("placement.skill." + name)}</span>{done ? <span className="bd-sr"> · {t("placement.done")}</span> : null}
              </li>;
            })}
          </ol>
          <div className="placement-header__actions">
            {remaining !== null ? <span className="placement-time" aria-label={c.remaining}><Clock3 size={15} aria-hidden /><bdi>{formatClock(remaining, locale)}</bdi></span> : null}
            <Button color="inherit" disabled={busy || micBusy} aria-label={c.exit} onClick={() => finished ? exit() : setDialog("exit")}><X size={18} aria-hidden /><span>{c.exit}</span></Button>
          </div>
        </div>
      </header>

      <div className="placement-main">
        {problem ? <Alert severity="error" action={!section ? <Button onClick={() => void resume()}>{c.retry}</Button> : undefined}>{errorText(problem, i18n)}</Alert> : null}
        {!section && !finished && !problem ? <p role="status">{t("state.loading")}</p> : null}
        {finished ? (
          <Paper className="placement-completion placement-surface" variant="outlined">
            <Check size={30} aria-hidden /><h1>{c.done}</h1><p>{c.doneBody}</p>
            <Button component={Link} href="/app/placement/result" variant="contained">{t("placement.seeResult")}</Button>
          </Paper>
        ) : null}
        {section && item ? (
          <>
            {remaining === 0 ? <Alert severity="info" role="status">{c.expired}</Alert> : null}
            {familiarization && <Alert severity="info">{locale === "fa" ? "آشنایی با آزمون · بدون تعیین نمره" : "Test familiarization · no score"}</Alert>}
            {selectedSkill === "listening" && !clip?.audioId && familiarization ? <Alert severity="info">{locale === "fa" ? "صوت موجود نیست. این بخش ارزیابی شنیدن نیست." : "No audio is available. This section does not assess listening."}</Alert> : selectedSkill === "listening" ? <PlacementListening key={section.attemptId} source={clip?.audioId ? "/api/media/" + clip.audioId : null}
              transcript={transcript} consumed={audioConsumed} begin={beginListening} /> : null}
            <div className="placement-question-layout" data-skill={selectedSkill}>
              <Paper component="section" className="placement-question placement-surface" variant="outlined">
                <h1 className="placement-question__number" ref={questionTitle} tabIndex={-1}>{c.question} {digits(index + 1)} <span>/ {digits(section.items.length)}</span></h1>
                <p className="placement-prompt placement-english" dir={item.stem.promptEn ? "ltr" : "auto"} lang={item.stem.promptEn ? "en" : undefined}>{item.stem.promptEn ?? item.stem.prompt}</p>
                {item.stem.options?.length ? (
                  <fieldset className="placement-options">
                    <legend className="bd-sr">{c.answer}</legend>
                    {item.stem.options.map((option, ordinal) => (
                      <label key={ordinal} data-selected={answers[item.id]?.value === option}>
                        <Radio size="small" name={item.id} checked={answers[item.id]?.value === option} disabled={busy}
                          onChange={() => queue.current?.write(item.id, option)} />
                        <span dir="auto">{option}</span>
                      </label>
                    ))}
                  </fieldset>
                ) : null}
                {!item.stem.options?.length && (selectedSkill === "listening" || selectedSkill === "reading") ? (
                  <div className="placement-editor"><label htmlFor="placement-short-answer">{c.answer}</label>
                    <input id="placement-short-answer" className="bd-input" dir="auto" maxLength={8000} disabled={busy}
                      value={answers[item.id]?.value ?? ""} onChange={(event) => queue.current?.write(item.id, event.target.value, 350)}
                      onBlur={() => queue.current?.flush()} /></div>
                ) : null}
                {item.stem.libraryTable && <table dir="ltr" lang="en" className="placement-library-table">
                  <caption>Books lent by desk and day</caption>
                  <thead><tr><th scope="col">Desk</th><th scope="col">Monday</th><th scope="col">Friday</th></tr></thead>
                  <tbody><tr><th scope="row">Desk A</th><td>12</td><td>30</td></tr><tr><th scope="row">Desk B</th><td>8</td><td>8</td></tr></tbody>
                </table>}
                {selectedSkill === "writing" ? (
                  <div className="placement-editor">
                    <label htmlFor="placement-written-answer">{c.answer}</label>
                    <textarea id="placement-written-answer" dir="ltr" lang="en" maxLength={8000} spellCheck={false} autoCorrect="off" autoCapitalize="off"
                      disabled={busy} value={answers[item.id]?.value ?? ""}
                      onChange={(event) => queue.current?.write(item.id, event.target.value, 350)} onBlur={() => queue.current?.flush()} />
                    <p>{t("placement.words", { n: countWords(answers[item.id]?.value ?? "") })}</p>
                  </div>
                ) : null}
                {selectedSkill === "speaking" ? (
                  <>
                    {section.mode !== "quick" && item.stem.cue ? <p className="placement-english" dir="ltr" lang="en">{item.stem.cue}</p> : null}
                    {visited.map((visitedIndex) => {
                      const entry = section.items[visitedIndex];
                      return <PlacementSpeaking key={entry.id} show={visitedIndex === index} full={section.mode !== "quick"}
                        savedMarker={answers[entry.id]?.saved === "recorded"}
                        onRecorded={() => queue.current?.write(entry.id, "recorded")}
                        onDiscarded={() => queue.current?.write(entry.id, "")}
                        onLocal={(hasAudio, busy) => recordState(entry.id, hasAudio, busy)} />;
                    })}
                  </>
                ) : null}
              </Paper>
              {selectedSkill === "reading" && item.stem.passage ? (
                <Paper component="section" className="placement-passage placement-surface" variant="outlined" aria-labelledby="placement-reading-title">
                  <h2 id="placement-reading-title">{c.passage}</h2><p className="placement-english" dir="ltr" lang="en">{item.stem.passage}</p>
                </Paper>
              ) : null}
              <Paper component="nav" className="placement-navigator placement-surface" variant="outlined" aria-label={c.questions}>
                <h2>{c.questions}</h2>
                <div>
                  {section.items.map((entry, pos) => {
                    const answer = answers[entry.id];
                    const state = answer?.state === "pending" ? "pending" : answer?.state === "failed" ? "failed"
                      : answer?.saved.trim() ? "answered" : "unanswered";
                    return <Button key={entry.id} variant={index === pos ? "contained" : "outlined"} data-answer={state}
                      aria-current={index === pos ? "step" : undefined} aria-label={c.question + " " + digits(pos + 1) + " · " + c[state]}
                      disabled={busy || micBusy} onClick={() => move(pos)}>{digits(pos + 1)}</Button>;
                  })}
                </div>
              </Paper>
            </div>
          </>
        ) : null}
      </div>
      {section && item ? (
        <footer className="placement-footer">
          <div className="placement-footer__inner">
            <Button variant="outlined" disabled={index === 0 || busy || micBusy} onClick={() => move(index - 1)}>{c.previous}</Button>
            <div className="placement-save"><span role="status">{saveLabel}</span>{hasFailed ? <Button onClick={() => queue.current?.retry()}>{c.retry}</Button> : null}</div>
            <Button variant="contained" disabled={busy || micBusy} onClick={() => {
              if (index + 1 < section.items.length) move(index + 1);
              else { queue.current?.flush(); setDialog("finish"); }
            }}>{index + 1 < section.items.length ? c.next : lastSkill ? c.finish : c.section}</Button>
          </div>
        </footer>
      ) : null}
      <Dialog open={dialog !== null} onClose={() => setDialog(null)} aria-labelledby="placement-dialog-title"
        slotProps={{ paper: { className: "placement-dialog-paper", sx: (theme) => ({
          "--player-primary": theme.palette.primary.main, "--player-on-primary": theme.palette.primary.contrastText,
          "--player-text": theme.palette.text.primary,
        }) } }}>
        <DialogTitle id="placement-dialog-title">{dialog === "exit" ? c.exitTitle : lastSkill ? c.finishTestTitle : c.finishTitle}</DialogTitle>
        <DialogContent>
          {dialog === "exit" ? (
            <><p>{c.exitClock}</p>{hasPending || hasFailed ? <p>{c.exitPending}</p> : null}{localAudio ? <p>{c.exitRecording}</p> : null}</>
          ) : (
            <><p>{c.unansweredCount} · <strong>{digits(Math.max(0, (section?.items.length ?? 0) - answered))}</strong></p><p>{c.noReturn}</p>
            {localAudio ? <p>{c.finishRecording}</p> : null}
            {hasPending ? <p role="status">{c.waitSaved}</p> : null}
            {hasFailed ? <Alert severity="warning" action={<Button onClick={() => queue.current?.retry()}>{c.retry}</Button>}>{c.retrySaved}</Alert> : null}</>
          )}
        </DialogContent>
        <DialogActions>
          <Button autoFocus onClick={() => setDialog(null)}>{c.stay}</Button>
          <Button variant="contained" disabled={dialog === "finish" && (hasPending || hasFailed || busy)}
            onClick={() => dialog === "exit" ? exit() : void finishSection()}>
            {dialog === "exit" ? c.exit : lastSkill ? c.finish : c.section}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
