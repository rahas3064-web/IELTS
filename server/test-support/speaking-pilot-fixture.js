// Isolated fixtures only. Never import from the production server or seed CLI.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { lessonContentHash, seedSpeakingDraft } from "../curriculum/content.js";
import { speakingDraft } from "../curriculum/speaking-draft.js";
import { ffmpegBinary } from "../speaking-wav.js";

export async function publishSyntheticLesson(db, samples = Buffer.alloc(1)) {
  await seedSpeakingDraft(db);
  const content = structuredClone(speakingDraft);
  content.contentVersion = 2;
  const sampleFor = (id) => samples instanceof Map ? samples.get(id) : samples;
  for (const asset of content.assets) {
    asset.mime = "audio/wav";
    asset.checksum = createHash("sha256").update(sampleFor(asset.id)).digest("hex");
  }
  const { rows: [version] } = await db.query(
    `insert into curriculum_lesson_versions (lesson_key, version, content, content_hash)
     values ($1,2,$2::jsonb,$3) returning id`,
    [content.lessonKey, JSON.stringify(content), lessonContentHash(content)]);
  for (const asset of content.assets) {
    const { rows: [media] } = await db.query(
      "insert into media_assets (kind, storage_key, mime, bytes) values ('audio',$1,'audio/wav',$2) returning id",
      ["synthetic/" + asset.id + ".wav", sampleFor(asset.id).length]);
    await db.query(
      `insert into curriculum_lesson_assets (lesson_version_id, asset_key, media_id, checksum, approved_at)
       values ($1,$2,$3,$4,now())`, [version.id, asset.id, media.id, asset.checksum]);
  }
  await db.query("update curriculum_lesson_versions set published_at = now() where id = $1", [version.id]);
  await db.query("update curriculum_station_mappings set lesson_version_id = $1", [version.id]);
  await db.query("update curriculum_path_versions set released = true");
  return version.id;
}

/** Reproducible surrogate for an audio transport test, not a human speech sample. */
export function fixtureBytes(container, { kind = "voiced", duration = 1.1, pitch = 145 } = {}) {
  const pcm = Buffer.alloc(Math.ceil(duration * 16000) * 2);
  let noise = 43;
  for (let i = 0; i < pcm.length / 2; i++) {
    const t = i / 16000;
    noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
    const envelope = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * t));
    const voiced = envelope * (0.2 * Math.sin(2 * Math.PI * pitch * t) + 0.1 * Math.sin(2 * Math.PI * pitch * 2 * t));
    const sample = kind === "silence" ? 0 : kind === "noise" ? 0.2 * (noise / 0x100000000 - 0.5) : voiced;
    pcm.writeInt16LE(Math.round(sample * 32767), i * 2);
  }
  const options = container === "mp4" ? ["-c:a", "aac", "-movflags", "frag_keyframe+empty_moov", "-f", "mp4"] :
    ["-c:a", "libopus", "-f", "webm"];
  const process = spawnSync(ffmpegBinary(), ["-loglevel", "error", "-f", "s16le", "-ar", "16000", "-ac", "1",
    "-i", "pipe:0", ...options, "pipe:1"], { input: pcm, maxBuffer: 8 * 1024 * 1024, timeout: 10000, windowsHide: true });
  if (process.status !== 0) throw new Error("Cannot encode synthetic audio fixture");
  return process.stdout;
}
