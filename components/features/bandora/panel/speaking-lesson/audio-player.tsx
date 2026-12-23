import { useRef, useState } from "react";
import { Pause, Play, RotateCcw, Square } from "lucide-react";
import { useT } from "@/src/i18n";

const labels = {
  fa: {
    play: "پخش", pause: "مکث", stop: "توقف و بازگشت به ابتدا", seek: "موقعیت پخش",
    loading: "در حال آماده‌سازی صدا…", buffering: "در حال دریافت صدا…",
    failed: "صدا پخش نشد. دوباره امتحان کن.", retry: "بارگیری دوباره",
  },
  en: {
    play: "Play", pause: "Pause", stop: "Stop and return to start", seek: "Playback position",
    loading: "Preparing audio…", buffering: "Buffering audio…",
    failed: "Audio couldn’t play. Try loading it again.", retry: "Reload audio",
  },
} as const;

function timeLabel(seconds: number) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

export function LessonAudio({ src, label, mark }: {
  src: string; label: string; mark?: { label: string; select: (seconds: number) => void };
}) {
  const { locale, digits } = useT();
  const c = labels[locale];
  const media = useRef<HTMLAudioElement>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);

  function sync() {
    const audio = media.current;
    if (!audio) return;
    const end = Number.isFinite(audio.duration) ? audio.duration : audio.seekable.length ? audio.seekable.end(audio.seekable.length - 1) : 0;
    setDuration(Number.isFinite(end) ? end : 0);
    setTime(audio.currentTime);
  }

  function fail() {
    setPlaying(false);
    setBuffering(false);
    setPhase("error");
  }

  async function toggle() {
    const audio = media.current;
    if (!audio) return;
    if (!audio.paused) { audio.pause(); return; }
    try {
      await audio.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) fail();
    }
  }

  return (
    <div className="vr-audio" role="group" aria-label={label} data-audio-state={phase} data-playing={playing || undefined}>
      <audio ref={media} src={src} preload="metadata"
        onLoadedMetadata={() => { sync(); setPhase("ready"); }}
        onDurationChange={sync} onTimeUpdate={sync} onProgress={sync}
        onPlay={(event) => {
          const current = event.currentTarget;
          current.closest(".vr-lesson")?.querySelectorAll("audio").forEach((other) => {
            if (other !== current && !other.paused) other.pause();
          });
          setPlaying(true);
        }}
        onPause={() => { setPlaying(false); setBuffering(false); }}
        onEnded={() => { setPlaying(false); setBuffering(false); sync(); }}
        onPlaying={() => { setPhase("ready"); setBuffering(false); }}
        onWaiting={() => { if (media.current && !media.current.paused) setBuffering(true); }}
        onError={fail}
      />
      <div className="vr-audio-head">
        <span className="vr-audio-label">{label}</span>
        {phase === "ready" && <bdi dir="ltr" className="vr-audio-time">
          {digits(timeLabel(time))}{duration > 0 && <> / {digits(timeLabel(duration))}</>}
        </bdi>}
      </div>
      {phase === "error" ? (
        <div className="vr-audio-error">
          <span role="alert">{c.failed}</span>
          <button type="button" className="vr-audio-button" aria-label={c.retry} onClick={() => {
            setTime(0); setDuration(0); setPhase("loading"); media.current?.load();
          }}><RotateCcw size={18} /></button>
        </div>
      ) : (
        <>
          <div className="vr-audio-controls">
            <button type="button" className="vr-audio-button vr-audio-play" aria-label={playing ? c.pause : c.play}
              title={playing ? c.pause : c.play} onClick={() => void toggle()}>
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <input type="range" dir="ltr" aria-label={c.seek} aria-valuetext={digits(timeLabel(time))}
              min={0} max={duration || 1} step={0.1} value={Math.min(time, duration)} disabled={phase !== "ready" || duration <= 0}
              onChange={(event) => {
                const audio = media.current;
                if (audio) { audio.currentTime = event.currentTarget.valueAsNumber; sync(); }
              }} />
            <button type="button" className="vr-audio-button" disabled={phase !== "ready"}
              aria-label={c.stop} title={c.stop} onClick={() => {
                const audio = media.current;
                if (audio) { audio.pause(); audio.currentTime = 0; sync(); }
              }}><Square size={16} /></button>
          </div>
          {mark && <button type="button" className="vr-mark" disabled={phase !== "ready"} onClick={() => {
            const audio = media.current;
            if (!audio || !Number.isFinite(audio.currentTime)) return;
            audio.pause();
            mark.select(Math.floor(audio.currentTime * 10) / 10);
          }}>{mark.label}</button>}
          {(phase === "loading" || buffering) && <span className="vr-audio-status" role="status">{phase === "loading" ? c.loading : c.buffering}</span>}
        </>
      )}
    </div>
  );
}
