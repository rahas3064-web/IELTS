import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Paper, Radio } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { learnerPalette } from "../ui/learner-palette";
import { Link, useParams } from "react-router-dom";
import { Wordmark } from "@/components/features/bandora/wordmark";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { useT } from "@/src/i18n";
import { api } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import "./reading-practice.css";

type Item = {
  id: string;
  stem: { prompt: string; options: string[] };
  savedValue: string;
  correct?: string;
  explanationFa?: string;
  explanationEn?: string;
  evidence?: string;
  tipFa?: string;
  tipEn?: string;
};
type Attempt = {
  status: "in_progress" | "scored"; passage: string; passageTitle: string;
  items: Item[]; answered: number; raw?: number; max?: number; unanswered?: number;
};

const words = {
  fa: {
    exercise: "درست، نادرست و ذکرنشده", review: "بررسی پاسخ‌ها", practice: "تمرین", reading: "خواندن",
    passage: "متن خواندنی", leave: "خروج از تمرین", answer: "پاسخ شما", correct: "پاسخ درست", tip: "نکتهٔ آزمون",
    labels: ["درست", "نادرست", "ذکرنشده"], definitions: ["جمله با متن هم‌خوان است.", "جمله با متن تناقض دارد.", "متن برای تأیید یا رد کافی نیست."],
    help: "راهنمای پاسخ", previous: "قبلی", next: "سؤال بعدی", reviewNext: "مرور سؤال بعدی",
    submit: "ثبت نهایی", confirm: "ثبت پاسخ‌ها؟", skip: "بی‌پاسخ", ok: "درست", wrong: "نادرست", saved: "پاسخ ثبت شد",
    current: "سؤال", remaining: "تعداد سؤال‌های بی‌پاسخ", final: "بعد از ثبت، پاسخ‌ها قابل تغییر نیستند.",
    plan: "رفتن به برنامهٔ مطالعه", why: "دلیل پاسخ", raw: "پاسخ درست", load: "در حال دریافت تمرین…",
    attempt: "برای دیدن نتیجه دست‌کم یک پاسخ ثبت کن.", goToText: "برو به متن", goToQuestion: "برو به سؤال",
  },
  en: {
    exercise: "True, False and Not Given", review: "Review your answers", practice: "Practice", reading: "Reading",
    passage: "Reading passage", leave: "Exit practice", answer: "Your answer", correct: "Correct answer", tip: "Test tip",
    labels: ["True", "False", "Not Given"], definitions: ["The statement agrees with the passage.", "The statement contradicts the passage.", "The passage does not provide enough information."],
    help: "How to choose", previous: "Previous", next: "Next question", reviewNext: "Review next question",
    submit: "Submit answers", confirm: "Submit your answers?", skip: "Unanswered", ok: "Correct", wrong: "Incorrect", saved: "Answers saved",
    current: "Question", remaining: "Unanswered questions", final: "Once submitted, your answers can’t be changed.",
    plan: "Go to study plan", why: "Why this answer?", raw: "correct answers", load: "Loading practice…",
    attempt: "Answer at least one question to see your result.", goToText: "Go to passage", goToQuestion: "Go to question",
  },
};

export function ReadingPracticePage() {
  const { resolvedTheme } = useTheme();
  return <div className="bd-learner" data-palette="cool" style={learnerPalette(resolvedTheme === "dark" ? "dark" : "light")}>
    <BandoraThemeProvider><ReadingPractice /></BandoraThemeProvider>
  </div>;
}

function ReadingPractice() {
  const i18n = useT();
  const { t, locale, digits } = i18n;
  const c = words[locale];
  const { attemptId } = useParams();
  const url = "/api/practice/attempts/" + attemptId;
  const [attempt, setAttempt] = useState<Attempt>();
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [problem, setProblem] = useState("");
  const [reload, setReload] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const questionHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    api.get<Attempt>(url + "/reading", { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) {
        setAttempt(data);
        setProblem("");
      }
    }).catch((error) => {
      if (!controller.signal.aborted) setProblem(errorText(error, i18n));
    });
    return () => controller.abort();
  }, [url, reload, i18n]);

  const item = attempt?.items[at];
  const review = attempt?.status === "scored";
  function pick(index: number) {
    setAt(index);
    requestAnimationFrame(() => questionHeading.current?.focus());
  }
  async function select(value: string) {
    if (!item || busy) return;
    setBusy(true);
    setProblem("");
    try {
      await api.put(url + "/reading", { itemId: item.id, value });
      setAttempt((prior) => {
        if (!prior) return prior;
        const items = prior.items.map((entry) => entry.id === item.id ? { ...entry, savedValue: value } : entry);
        return { ...prior, items, answered: items.filter((entry) => entry.savedValue !== "").length };
      });
    } catch (error) {
      setProblem(errorText(error, i18n));
    } finally {
      setBusy(false);
    }
  }
  async function finish() {
    if (!attempt?.answered || busy) return;
    setBusy(true);
    setProblem("");
    try {
      const result = await api.post<Attempt>(url + "/submit", {
        answers: attempt.items.map((entry) => ({ itemId: entry.id, value: entry.savedValue })),
      });
      setAttempt(result);
      setConfirm(false);
      setAt(0);
      requestAnimationFrame(() => heading.current?.focus());
    } catch (error) {
      setConfirm(false);
      setProblem(errorText(error, i18n));
    } finally {
      setBusy(false);
    }
  }
  const total = attempt?.items.length ?? 0;
  const marks = item?.evidence;
  const marker = (entry: Item) => !entry.savedValue ? "empty" : entry.savedValue === entry.correct ? "correct" : "wrong";
  return (
    <Box component="main" className="reading-focus" sx={(theme) => ({
      "--read-bg": theme.palette.background.default, "--read-paper": theme.palette.background.paper,
      "--read-ink": theme.palette.text.primary, "--read-muted": theme.palette.text.secondary,
      "--read-border": theme.palette.divider, "--read-accent": theme.palette.mode === "dark" ? "#A6BCD3" : "#49627D",
      "--read-action": theme.palette.mode === "dark" ? "#A6BCD3" : "#1A2332",
      "--read-on-action": theme.palette.mode === "dark" ? "#1A2332" : "#FFFFFF",
      "--read-hover": theme.palette.action.hover, "--read-good": theme.palette.success.main, "--read-bad": theme.palette.error.main,
    })}>
      <Paper component="header" variant="outlined" className="reading-focus__bar">
        <Wordmark /><span>{review ? c.review : c.practice}</span>
        <Button component={Link} to="/app/practice" variant="outlined" size="small" disabled={busy}>{c.leave}</Button>
      </Paper>
      <header className="reading-focus__title">
        <h1 ref={heading} tabIndex={-1}>{review ? c.review : c.exercise}</h1>
        <p>{c.reading}{total > 0 && <> · {digits(total)} {locale === "fa" ? "سؤال" : "questions"} · {digits(10)} {locale === "fa" ? "دقیقه" : "min"}</>}</p>
      </header>
      {problem && <Alert severity="error" action={!attempt && <Button onClick={() => setReload(reload + 1)}>{t("state.retry")}</Button>}>{problem}</Alert>}
      {!attempt && !problem && <p role="status">{c.load}</p>}
      {attempt && item && <>
        {review && <section className="reading-focus__summary" aria-label={c.review}>
          <div><strong>{digits(attempt.raw ?? 0)} / {digits(attempt.max ?? total)} {c.raw}</strong>
          <p>{c.remaining}: {digits(attempt.unanswered ?? 0)}</p></div>
          <div className="reading-focus__pips" aria-hidden="true">{attempt.items.map((entry) => <span key={entry.id} data-mark={marker(entry)} />)}</div>
        </section>}
        <div className="reading-focus__layout">
          <Paper component="section" variant="outlined" className="reading-focus__passage" aria-labelledby="reading-passage">
            <h2 id="reading-passage" tabIndex={-1}>{c.passage}</h2>
            <a className="reading-focus__jump" href="#reading-question" onClick={(event) => {
              event.preventDefault();
              questionHeading.current?.focus();
            }}>{c.goToQuestion}</a>
            <div lang="en" dir="ltr" className="reading-focus__text">
              <h3>{attempt.passageTitle}</h3>
              {attempt.passage.split(/\n\s*\n/u).map((paragraph, index) => {
                const position = review && marks ? paragraph.indexOf(marks) : -1;
                return <p key={paragraph}><strong aria-hidden="true">{String.fromCharCode(65 + index)}</strong><span>
                  {position < 0 || !marks ? paragraph : <>{paragraph.slice(0, position)}<mark>{marks}</mark>{paragraph.slice(position + marks.length)}</>}
                </span></p>;
              })}
            </div>
          </Paper>
          <Paper component="section" variant="outlined" className="reading-focus__question">
            <div className="reading-focus__line">
              <h2 id="reading-question" ref={questionHeading} tabIndex={-1}>{c.current} {digits(at + 1)} / {digits(total)}</h2>
              {!review && <small role="status">{digits(attempt.answered)} / {digits(total)} · {c.saved}</small>}
            </div>
            {!review && <LinearProgress variant="determinate" aria-label={c.saved} value={attempt.answered / total * 100} />}
            <div className="reading-focus__numbers" role="group" aria-label={c.current}>
              {attempt.items.map((entry, index) => {
                const state = review ? marker(entry) : entry.savedValue ? "answered" : "empty";
                const label = state === "correct" ? c.ok : state === "wrong" ? c.wrong : state === "answered" ? c.saved : c.skip;
                return <Button key={entry.id} variant="outlined" type="button" aria-current={at === index ? "step" : undefined}
                  data-mark={state} aria-label={c.current + " " + digits(index + 1) + " · " + label}
                  onClick={() => pick(index)}>{review && <span aria-hidden="true">{state === "correct" ? "✓ " : state === "wrong" ? "× " : "– "}</span>}{digits(index + 1)}</Button>;
              })}
            </div>
            <a className="reading-focus__jump" href="#reading-passage" onClick={(event) => {
              event.preventDefault();
              document.getElementById("reading-passage")?.focus();
            }}>{c.goToText}</a>
            <p className="reading-focus__prompt" dir="ltr" lang="en">{item.stem.prompt}</p>
            {review ? <>
              <div className="reading-focus__choices">
                <div data-mark={marker(item)}><small>{c.answer}</small><strong dir="ltr">{item.savedValue || c.skip}</strong></div>
                <div data-mark="correct"><small>{c.correct}</small><strong dir="ltr" lang="en">{item.correct}</strong></div>
              </div>
              <h3>{c.why}</h3><p>{locale === "fa" ? item.explanationFa : item.explanationEn}</p>
              {item.tipFa && <aside className="reading-focus__guide"><strong>{c.tip}</strong><p>{locale === "fa" ? item.tipFa : item.tipEn}</p></aside>}
            </> : <>
              <fieldset aria-busy={busy} className="reading-focus__options"><legend>{c.answer}</legend>
                {item.stem.options.map((option, index) => <label key={option} data-selected={item.savedValue === option}>
                  <Radio size="small" name={item.id} checked={item.savedValue === option} onChange={() => void select(option)} />
                  <strong dir="ltr" lang="en">{option}</strong>{locale === "fa" && <small>{c.labels[index]}</small>}
                </label>)}
              </fieldset>
              <aside className="reading-focus__guide"><strong>{c.help}</strong>
                <dl>{c.labels.map((label, index) => <div key={label}><dt>{label}</dt><dd>{c.definitions[index]}</dd></div>)}</dl>
              </aside>
            </>}
          </Paper>
        </div>
        <footer className="reading-focus__actions">
          {review ? <Button component={Link} to="/app/plan" variant="outlined">{c.plan}</Button>
            : <small>{attempt.answered ? c.final : c.attempt}</small>}
          <div><Button variant="outlined" disabled={at === 0} onClick={() => pick(at - 1)}>{c.previous}</Button>
          {at < total - 1 ? <Button variant="contained" onClick={() => pick(at + 1)}>{review ? c.reviewNext : c.next}</Button>
            : !review && <Button variant="contained" onClick={() => setConfirm(true)} disabled={!attempt.answered || busy}>{c.submit}</Button>}</div>
        </footer>
        <Dialog open={confirm} onClose={() => { if (!busy) setConfirm(false); }} aria-labelledby="reading-confirm">
          <DialogTitle id="reading-confirm">{c.confirm}</DialogTitle>
          <DialogContent><p>{c.remaining}: {digits(total - attempt.answered)}</p><p>{c.final}</p></DialogContent>
          <DialogActions><Button autoFocus disabled={busy} onClick={() => setConfirm(false)}>{t("common.back")}</Button>
            <Button variant="contained" disabled={busy} onClick={() => void finish()}>{c.submit}</Button></DialogActions>
        </Dialog>
      </>}
    </Box>
  );
}
