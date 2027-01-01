import { Alert, Button, Dialog, DialogContent, DialogTitle, Paper, Skeleton, Typography, useMediaQuery } from "@mui/material";
import { BookOpen, Check, CaretLeft as ChevronLeft, CaretRight as ChevronRight, LockKey as LockKeyhole, X } from "@/src/design-system/icons/phosphor";
import { useState } from "react";
import { Link } from "react-router-dom";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { useT } from "@/src/i18n";
import { useAuth } from "@/src/auth/auth-provider";
import { useFrame, type FrameData } from "../shell/frame-context";
import { earnedDone } from "./path-preview";
import "./learning-path.css";

type Chapter = FrameData["path"]["chapters"][number];
type Station = Chapter["nodes"][number];

const copy = {
  fa: {
    next: "قدم بعدی", noLesson: "درسی برای شروع در دسترس نیست", assess: "شروع تعیین سطح", assessTitle: "از تعیین سطح شروع کن", activeChapter: "فصل فعلی",
    empty: "فعلاً فصلی برای نمایش در مسیرت وجود ندارد.", details: "جزئیات ایستگاه", close: "بستن",
    completed: "تکمیل‌شده", locked: "قفل", unpublished: "هنوز منتشر نشده",
    unavailable: "درس این ایستگاه در حال حاضر در دسترس نیست. برای تمرین، به مرکز تمرین برو.",
    chapterLocked: "این فصل هنوز برای مسیرت باز نشده است.",
    nodeLocked: "این ایستگاه هنوز باز نشده است.",
    practice: "رفتن به مرکز تمرین", select: "یک ایستگاه را برای دیدن جزئیات انتخاب کن.",
  },
  en: {
    next: "Next step", noLesson: "No lesson is available to start", assess: "Start placement", assessTitle: "Start with placement", activeChapter: "Current chapter",
    empty: "There are no chapters on your path to show yet.", details: "Station details", close: "Close",
    completed: "Completed", locked: "Locked", unpublished: "Not yet published",
    unavailable: "This station has no available lesson. You can continue practising in the Practice Center.",
    chapterLocked: "This chapter is still locked for your path.",
    nodeLocked: "This station is still locked.",
    practice: "Go to Practice Center", select: "Select a station to see its details.",
  },
} as const;

function LearningPath() {
  const { locale, t, digits } = useT();
  const { data, loading, failed, refetch } = useFrame();
  const assessed = Boolean(useAuth().me?.placementCompleted);
  const [selectedId, setSelectedId] = useState<string>();
  const [dialog, setDialog] = useState(false);
  const desktop = useMediaQuery("(min-width: 1150px)");
  const c = copy[locale];
  const Chevron = locale === "fa" ? ChevronLeft : ChevronRight;
  const path = data?.path;
  const chapters = path?.chapters ?? [];

  function state(chapter: Chapter, node: Station) {
    if (chapter.locked || node.state === "locked") return "locked";
    if (earnedDone(path?.mode ?? "start", node.state)) return "completed";
    return "unpublished";
  }

  function chapterTitle(chapter: Chapter, index: number) {
    if (locale === "fa" && chapter.titleFa) return chapter.titleFa;
    return t("path.chapter", { n: digits(index + 1), from: digits(chapter.from), to: digits(chapter.to) });
  }

  function stationTitle(node: Station) {
    return (locale === "fa" && node.titleFa) || t("path.kind." + node.kind);
  }

  const currentChapter = chapters.find((item) => !item.locked && item.nodes.some((node) => node.state === "current"));
  const selectedChapter = chapters.find((chapter) => chapter.nodes.some((node) => node.id === selectedId));
  const chapter = selectedChapter ?? currentChapter ?? chapters.find((item) => !item.locked) ?? chapters[0];
  const node = chapter?.nodes.find((item) => item.id === selectedId)
    ?? chapter?.nodes.find((item) => item.state === "current") ?? chapter?.nodes[0];
  const detailsState = chapter && node ? state(chapter, node) : null;
  const detail = chapter && node ? (
    <>
      <Typography component="h3" variant="h4">{stationTitle(node)}</Typography>
      <Typography color="text.secondary">{detailsState === "locked"
        ? chapter.locked ? c.chapterLocked : c.nodeLocked
        : detailsState === "completed" ? c.completed : c.unavailable}</Typography>
    </>
  ) : <Typography color="text.secondary">{c.select}</Typography>;

  return (
    <section className="lp-page">
      {failed ? <Alert severity="error" action={<Button onClick={() => void refetch()}>{locale === "fa" ? "تلاش دوباره" : "Try again"}</Button>}>
        {t("home.frameError")}
      </Alert> : loading && !data ? <Skeleton variant="rounded" height={240} /> : <>
        <Paper component="section" aria-labelledby="lp-next-title" variant="outlined" className="lp-focus">
          <div className="lp-focus-copy">
            <span className="lp-kicker">{c.next}</span>
            <Typography id="lp-next-title" component="h2" variant="h3">{assessed ? c.noLesson : c.assessTitle}</Typography>
          </div>
          <div className="lp-focus-action"><Button component={Link} variant="contained" to={assessed ? "/app/practice" : "/app/placement/intro"} endIcon={<Chevron size={18} />}>{assessed ? c.practice : c.assess}</Button></div>
        </Paper>
        {!chapters.length ? (
        <Paper variant="outlined" className="lp-empty"><Typography>{c.empty}</Typography></Paper>
      ) : (
        <div className="lp-layout">
          <div className="lp-collection">
            {chapters.map((item, index) => (
              <Paper variant="outlined" key={item.key} component="section" className="lp-chapter">
                <header className="lp-chapter-header">
                  <span className="lp-art" aria-hidden="true">{item.locked ? <LockKeyhole size={27} /> : <BookOpen size={34} />}</span>
                  <div>
                    {item === currentChapter && <span className="lp-kicker">{c.activeChapter}</span>}
                    <Typography component="h3" variant="h4">{chapterTitle(item, index)}</Typography>
                    {item.locked && <Typography variant="body2" color="text.secondary">{c.chapterLocked}</Typography>}
                  </div>
                </header>
                {item.nodes.map((station) => {
                  const status = state(item, station);
                  const Glyph = status === "locked" ? LockKeyhole : status === "completed" ? Check : BookOpen;
                  return (
                    <Button key={station.id} className="lp-lesson" data-state={status}
                      aria-pressed={desktop ? node?.id === station.id : undefined}
                      aria-haspopup={desktop ? undefined : "dialog"}
                      onClick={() => { setSelectedId(station.id); if (!desktop) setDialog(true); }}>
                      <span className="lp-icon"><Glyph size={19} aria-hidden="true" /></span>
                      <span className="lp-lesson-text"><strong>{stationTitle(station)}</strong></span>
                      <span className="lp-status" data-state={status}>{c[status]}</span>
                      <Chevron className="lp-chevron" size={17} aria-hidden="true" />
                    </Button>
                  );
                })}
              </Paper>
            ))}
          </div>
          {desktop && (
            <Paper variant="outlined" component="aside" aria-label={c.details} className="lp-details">
              <Typography component="span" variant="caption" className="lp-kicker">{c.details}</Typography>
              {detail}
            </Paper>
          )}
        </div>
      )}
      </>}
      {!desktop && (
        <Dialog open={dialog && !!node && !failed} onClose={() => setDialog(false)}
          aria-labelledby="lp-sheet-title" slotProps={{ container: { className: "lp-sheet-anchor" }, paper: { className: "lp-sheet" } }}>
          <DialogTitle className="lp-sheet-heading" id="lp-sheet-title">
            {c.details}<Button aria-label={c.close} onClick={() => setDialog(false)}><X size={19} aria-hidden="true" /></Button>
          </DialogTitle>
          <DialogContent className="lp-details">{detail}</DialogContent>
        </Dialog>
      )}
    </section>
  );
}

export function LearningPathPage() {
  return <BandoraThemeProvider><LearningPath /></BandoraThemeProvider>;
}
