import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ffmpegBinary } from "../speaking-wav.js";
import { MAX_SPEAKING_BYTES } from "../speaking-storage.js";
import { ApiError } from "../core/errors.js";

const RATE = 16000;
const MAX_SECONDS = 61;
const MIME = {
  "audio/webm": { demuxer: "matroska", codec: "opus" },
  "audio/mp4": { demuxer: "mov", codec: "aac" },
};

function reject(reason, status = 422) {
  throw new ApiError(status, "validation_failed", { details: { reason } });
}

function probe(input, { demuxer }, binary) {
  return new Promise((resolve, rejectProbe) => {
    const process = spawn(binary, ["-hide_banner", "-nostats", "-xerror", "-err_detect", "explode",
      "-protocol_whitelist", "file,pipe", "-threads", "1", "-f", demuxer,
      ...(demuxer === "mov" ? ["-enable_drefs", "0"] : []), "-i", input,
      "-map", "0:a:0", "-vn", "-sn", "-dn", "-t", "62", "-ar", String(RATE), "-ac", "1",
      "-c:a", "pcm_s16le", "-f", "s16le", "pipe:1"], { windowsHide: true });
    const pcm = [];
    let diagnostics = "";
    let length = 0;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; process.kill(); }, 10000);
    process.stdout.on("data", (chunk) => {
      length += chunk.length;
      if (length > RATE * 2 * 62 + 8192) process.kill();
      else pcm.push(chunk);
    });
    process.stderr.on("data", (chunk) => {
      if (diagnostics.length < 32768) diagnostics += chunk.toString().slice(0, 32768 - diagnostics.length);
    });
    process.stdin.on("error", () => {});
    process.once("error", () => {
      clearTimeout(timer);
      rejectProbe(new ApiError(503, "internal", { details: { reason: "validator_unavailable" } }));
    });
    process.once("close", (code) => {
      clearTimeout(timer);
      if (timedOut) rejectProbe(new ApiError(503, "internal", { details: { reason: "validation_timeout" } }));
      else resolve({ code, pcm: Buffer.concat(pcm), diagnostics });
    });
    process.stdin.end();
  });
}

/** Experimental local signal check: level, periodicity and modulation.
 * Borderline clips are not marked as speech. No metrics are returned to users.
 */
export function detectSpeech(pcm) {
  const frameSize = 480;
  const voicedLevels = [];
  let audible = 0;
  for (let base = 0; base + frameSize * 2 <= pcm.length; base += frameSize * 2) {
    const samples = new Float64Array(frameSize);
    let energy = 0;
    let sum = 0;
    let crossings = 0;
    for (let i = 0; i < frameSize; i++) {
      samples[i] = pcm.readInt16LE(base + 2 * i) / 32768;
      energy += samples[i] ** 2;
      sum += samples[i];
      if (i && (samples[i] >= 0) !== (samples[i - 1] >= 0)) crossings++;
    }
    const mean = sum / frameSize;
    const rms = Math.sqrt(Math.max(0, energy / frameSize - mean ** 2));
    if (rms < 0.003) continue;
    audible++;
    if (crossings < 5 || crossings > 160) continue;
    let periodicity = 0;
    for (let lag = 36; lag <= 205; lag += 2) {
      let a = 0; let b = 0; let ab = 0;
      for (let i = lag; i < frameSize; i += 2) {
        const x = samples[i] - mean;
        const y = samples[i - lag] - mean;
        a += x * x;
        b += y * y;
        ab += x * y;
      }
      periodicity = Math.max(periodicity, ab / (Math.sqrt(a * b) || 1));
    }
    if (periodicity >= 0.60) voicedLevels.push(rms);
  }
  if (!audible) return "silent";
  if (!voicedLevels.length && audible >= 12) return "background_noise";
  if (voicedLevels.length < 4) return "speech_uncertain";
  voicedLevels.sort((a, b) => a - b);
  const variation = voicedLevels[Math.floor(voicedLevels.length * 0.8)] / voicedLevels[Math.floor(voicedLevels.length * 0.2)];
  return variation >= 1.22 ? "speech" : "speech_uncertain";
}

export async function validateRecording(input, declaredMime) {
  if (!Buffer.isBuffer(input) || !input.length) reject("audio_missing", 400);
  if (input.length > MAX_SPEAKING_BYTES) reject("audio_too_large", 413);
  const type = String(declaredMime ?? "").split(";")[0].trim().toLowerCase();
  const format = Object.hasOwn(MIME, type) ? MIME[type] : null;
  if (!format) reject("audio_format", 415);
  const header = input.subarray(0, 256);
  const webm = header.length >= 4 && header.readUInt32BE(0) === 0x1a45dfa3 &&
    header.includes(Buffer.from([0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d]));
  const mp4 = header.subarray(4, 8).toString("ascii") === "ftyp";
  if ((type === "audio/webm" && !webm) || (type === "audio/mp4" && !mp4)) reject("audio_format", 415);
  const directory = await mkdtemp(join(tmpdir(), "bandora-pilot-audio-"));
  const file = join(directory, "input");
  let decoded;
  try {
    await writeFile(file, input, { flag: "wx", mode: 0o600 });
    decoded = await probe(file, format, ffmpegBinary());
  } finally {
    await unlink(file).catch((error) => { if (error.code !== "ENOENT") throw error; });
    await rmdir(directory);
  }
  const { code, pcm, diagnostics } = decoded;
  if (code !== 0 || !pcm.length) reject("audio_corrupt");
  const streams = diagnostics.split("\n").filter((line) => /^\s*Stream #0:\d+/.test(line));
  if (!streams.some((line) => new RegExp("Audio: " + format.codec + "\\b").test(line)) ||
      streams.some((line) => line.includes("Video:"))) reject("audio_format", 415);
  if (pcm.length / (RATE * 2) > MAX_SECONDS) reject("audio_too_long");
  const signal = detectSpeech(pcm);
  if (signal !== "speech") reject(signal);
  return { mime: type, durationMs: Math.round(pcm.length * 1000 / (RATE * 2)), digest: createHash("sha256").update(input).digest("hex") };
}
