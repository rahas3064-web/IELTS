import { useEffect, useRef } from "react";

export function LiveWaveform({ stream }: { stream: MediaStream | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !stream || !window.AudioContext) return;
    const paint = element.getContext("2d");
    if (!paint) return;
    const wave = { element, stream, paint };
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let context: AudioContext | undefined;
    let frame = 0;

    function reset() {
      cancelAnimationFrame(frame);
      wave.paint.clearRect(0, 0, wave.element.width, wave.element.height);
      wave.element.removeAttribute("data-waveform");
      void context?.close().catch(() => {});
      context = undefined;
    }

    function start() {
      reset();
      if (motion.matches) return;
      try {
        const audio = new AudioContext();
        context = audio;
        const analyser = audio.createAnalyser();
        analyser.fftSize = 512;
        audio.createMediaStreamSource(wave.stream).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const { width, height } = wave.element;
        const ink = getComputedStyle(wave.element).color;
        let lastFrame = 0;
        function draw(now: number) {
          if (context !== audio || audio.state !== "running" || !wave.stream.active) return;
          if (now - lastFrame >= 40) {
            lastFrame = now;
            analyser.getByteTimeDomainData(samples);
            wave.paint.clearRect(0, 0, width, height);
            wave.paint.strokeStyle = ink;
            wave.paint.lineWidth = 1.5;
            wave.paint.beginPath();
            for (let n = 0; n < samples.length; n++) {
              const x = n * width / (samples.length - 1);
              const y = height / 2 + (samples[n] - 128) * height / 256;
              if (n === 0) wave.paint.moveTo(x, y);
              else wave.paint.lineTo(x, y);
            }
            wave.paint.stroke();
            wave.element.dataset.waveform = "live";
          }
          frame = requestAnimationFrame(draw);
        }
        void audio.resume().then(() => {
          if (context === audio) frame = requestAnimationFrame(draw);
        }).catch(() => { if (context === audio) reset(); });
      } catch {
        reset();
      }
    }

    start();
    motion.addEventListener("change", start);
    return () => { motion.removeEventListener("change", start); reset(); };
  }, [stream]);

  return <canvas ref={canvas} className="vr-waveform" aria-hidden="true" width={320} height={48} />;
}
