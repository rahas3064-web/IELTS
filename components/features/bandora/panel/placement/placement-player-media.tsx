import { useEffect, useRef, useState } from "react";
import { Alert, Button, Paper } from "@mui/material";
import { Microphone as Mic, Play, Square, Trash as Trash2 } from "@/src/design-system/icons/phosphor";
import { formatClock, useT } from "@/src/i18n";
import { useRecorder } from "@/components/features/bandora/panel/speaking/use-recorder";
import { playerCopy } from "./placement-player-copy";

export function PlacementListening({ source, transcript, consumed, begin }: {
  source: string | null;
  transcript?: string;
  consumed: boolean;
  begin: () => Promise<boolean>;
}) {
  const { t, locale } = useT();
  const c = playerCopy[locale];
  const audio = useRef<HTMLAudioElement>(null);
  const busy = useRef(false);
  const [status, setStatus] = useState<"idle" | "starting" | "playing" | "transcript" | "ended" | "failed" | "used">("idle");
  async function play() {
    if (busy.current || consumed || status !== "idle") return;
    busy.current = true;
    setStatus("starting");
    try {
      const first = await begin();
      if (!first) { setStatus("used"); return; }
      if (!source && transcript) { setStatus("transcript"); return; }
      if (!audio.current) { setStatus("failed"); return; }
      await audio.current.play();
      setStatus("playing");
    } catch {
      setStatus("failed");
    } finally {
      busy.current = false;
    }
  }
  return (
    <Paper component="section" variant="outlined" className="placement-listening placement-surface">
      <h2>{c.audioTitle}</h2>
      {source ? <audio ref={audio} src={source} preload="metadata" onEnded={() => setStatus("ended")}
        onError={() => { if (status === "playing") setStatus("failed"); }} /> : null}
      {!source && !consumed && status === "idle" ? <p>{c.unavailableAudio}</p> : null}
      {status === "transcript" || (status === "failed" && consumed && transcript) ? <div><strong>{c.transcriptLabel}</strong><p className="placement-english" dir="ltr" lang="en">{transcript}</p></div> : null}
      {status === "failed" ? <Alert severity="warning">{c.audioFailed}</Alert> : null}
      {consumed && status === "idle" || status === "used" ? <p role="status">{c.consumed}</p> : null}
      {status === "playing" ? <p role="status">{c.playing}</p> : null}
      {status === "ended" ? <p role="status">{c.playbackDone}</p> : null}
      {!consumed && status === "idle" && (source || transcript) ? (
        <Button variant="contained" onClick={() => void play()} startIcon={<Play size={16} aria-hidden />}>
          {source ? t("placement.playOnce") : c.transcript}
        </Button>
      ) : null}
      {status === "starting" ? <p role="status">{t("state.loading")}</p> : null}
    </Paper>
  );
}

export function PlacementSpeaking({ full, show, savedMarker, onRecorded, onDiscarded, onLocal }: {
  full: boolean;
  show: boolean;
  savedMarker: boolean;
  onRecorded: () => void;
  onDiscarded: () => void;
  onLocal: (hasAudio: boolean, busy: boolean) => void;
}) {
  const { t, locale } = useT();
  const c = playerCopy[locale];
  const recorder = useRecorder(full ? 2 : 1);
  const prepAt = useRef(Date.now() + (full ? 60_000 : 0));
  const [prep, setPrep] = useState(full ? 60 : 0);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const reported = useRef<string | null>(null);
  const report = useRef({ onRecorded, onLocal });
  report.current = { onRecorded, onLocal };

  useEffect(() => {
    if (!full) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((prepAt.current - Date.now()) / 1000));
      setPrep(left);
      if (left === 0) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [full]);

  useEffect(() => {
    if (!recorder.audioUrl || reported.current === recorder.audioUrl) return;
    reported.current = recorder.audioUrl;
    report.current.onRecorded();
  }, [recorder.audioUrl]);

  useEffect(() => {
    report.current.onLocal(Boolean(recorder.audioUrl), starting || recorder.phase === "recording" || stopping);
  }, [recorder.audioUrl, recorder.phase, starting, stopping]);

  useEffect(() => {
    if (recorder.phase !== "recording") setStopping(false);
  }, [recorder.phase]);

  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => { if (!show) audio.current?.pause(); }, [show]);

  async function start() {
    setStarting(true);
    try { await recorder.start(); } finally { setStarting(false); }
  }
  const problem = recorder.phase === "denied" ? c.micDenied
    : recorder.phase === "unsupported" ? c.micUnavailable : recorder.phase === "error" ? c.micError : null;

  return (
    <section className="placement-speaking" hidden={!show}>
      <p>{c.recordingPrivacy}</p>
      {prep > 0 ? <p>{c.preparing} <b className="placement-clock">{formatClock(prep, locale)}</b></p> : null}
      {problem ? <Alert severity="warning">{problem}</Alert> : null}
      {recorder.phase === "recording" ? (
        <>
          <p>{c.recording} <b className="placement-clock">{formatClock(recorder.elapsed, locale)} / {formatClock(recorder.limit, locale)}</b></p>
          <Button variant="contained" disabled={stopping} onClick={() => { setStopping(true); recorder.stop(); }} startIcon={<Square size={16} aria-hidden />}>{c.stopMic}</Button>
        </>
      ) : null}
      {recorder.audioUrl ? (
        <>
          <audio ref={audio} src={recorder.audioUrl} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
          <Button variant="outlined" onClick={() => {
            if (playing) audio.current?.pause();
            else { setPlaybackFailed(false); void audio.current?.play().catch(() => setPlaybackFailed(true)); }
          }} startIcon={<Play size={16} aria-hidden />}>{playing ? c.pauseRecording : c.playRecording}</Button>
          {playbackFailed ? <Alert severity="warning">{c.audioFailed}</Alert> : null}
          <Button onClick={() => { setPlaying(false); setPlaybackFailed(false); recorder.discard(); onDiscarded(); }} startIcon={<Trash2 size={16} aria-hidden />}>{c.discard}</Button>
        </>
      ) : null}
      {savedMarker && !recorder.audioUrl ? <p>{c.noLocalClip}</p> : null}
      {prep === 0 && recorder.phase !== "recording" && !recorder.audioUrl ? (
        <Button variant="contained" disabled={starting} onClick={() => void start()} startIcon={<Mic size={18} aria-hidden />}>{starting ? t("state.loading") : c.startMic}</Button>
      ) : null}
    </section>
  );
}
