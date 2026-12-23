import { randomUUID } from "node:crypto";
import { readFile, stat, mkdtemp, mkdir, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { createServer } from "vite";
import { createApi } from "../server/api.js";
import { createSessionService } from "../server/auth/sessions.js";
import { setSessionCookie } from "../server/auth/cookies.js";
import { hashPassword } from "../server/passwords.js";
import { applyMigrations } from "../server/migrate.js";
import { startPilot, pilotFlags } from "../server/curriculum/pilot.js";
import { PILOT_STATION, speakingDraft } from "../server/curriculum/speaking-draft.js";
import { expirePilotAudio } from "../server/curriculum/runner.js";
import { publishSyntheticLesson } from "../server/test-support/speaking-pilot-fixture.js";

// Explicit local-only input. This script never opens the configured application database.
const input = process.argv[2];
if (!input) throw new Error("Usage: node scripts/preview-speaking-pilot.mjs <local-wav-directory-or-file>");
const isDirectory = (await stat(input)).isDirectory();
const samples = new Map();
for (const asset of speakingDraft.assets) {
  const wav = await readFile(isDirectory ? path.join(input, asset.id + ".wav") : input);
  if (wav.subarray(0, 4).toString() !== "RIFF" || wav.subarray(8, 12).toString() !== "WAVE") {
    throw new Error("A local WAV fixture is required for " + asset.id);
  }
  samples.set(asset.id, wav);
}
const root = fileURLToPath(new URL("../", import.meta.url));
const mediaDir = await mkdtemp(path.join(tmpdir(), "bandora-rec005b-media-"));
const synthetic = path.join(mediaDir, "synthetic");
await mkdir(synthetic);
for (const [id, wav] of samples) await writeFile(path.join(synthetic, id + ".wav"), wav);

const db = new PGlite();
await db.waitReady;
await applyMigrations(db, path.join(root, "db", "migrations"));
await publishSyntheticLesson(db, samples);
const users = { fa: randomUUID(), en: randomUUID() };
const secret = randomUUID() + randomUUID();
const password = await hashPassword(randomUUID());
const config = {
  NODE_ENV: "test", SESSION_SECRET: secret, OTP_PEPPER: randomUUID() + randomUUID(),
  SPEAKING_PILOT: "true", SPEAKING_PILOT_USER_IDS: Object.values(users).join(","),
};
for (const [locale, id] of Object.entries(users)) {
  // Reserved to this in-memory demo. SMS transport is absent.
  await db.query("insert into users (id,phone,first_name,last_name,locale,password_hash,phone_verified_at) values ($1,$2,'Pilot','Fixture',$3,$4,now())",
    [id, locale === "fa" ? "09000000001" : "09000000002", locale, password]);
  await db.query(
    `insert into learner_profiles (user_id, exam_type, exam_date_precision, daily_minutes, study_days, onboarding_completed_at)
     values ($1,$2,'unknown',20,'{0,1,2,3,4}'::smallint[],now())`, [id, locale === "fa" ? "academic" : "general"]);
}
const port = 4192;
const origin = "http://127.0.0.1:" + port;
const app = express();
const vite = await createServer({
  root, envFile: false, server: {
    middlewareMode: true, hmr: false,
    fs: { deny: ["**/.env*", "**/data/**", "**/.git/**", "**/*.pem", "**/*.crt"] },
  }, appType: "spa",
});
let externalAttempts = 0;
const localFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  if (!String(input instanceof Request ? input.url : input).startsWith(origin + "/")) {
    externalAttempts++;
    throw new Error("Outbound fetch disabled in the isolated Speaking preview");
  }
  return localFetch(input, init);
};
app.use((_req, res, next) => {
  res.set({
    "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'",
    "Permissions-Policy": "microphone=(self)",
  });
  next();
});
app.get("/__pilot/evidence", (_req, res) => res.json({ database: "PGlite memory only", externalAttempts, externalFeedback: false }));
app.get("/__pilot/:locale", async (req, res) => {
  const userId = Object.hasOwn(users, req.params.locale) ? users[req.params.locale] : null;
  if (!userId) return res.sendStatus(404);
  const session = await createSessionService({ db, secret }).start({ userId });
  setSessionCookie(res, session.cookieValue, { secure: false, maxAgeMs: session.maxAgeMs });
  if (req.query.lesson !== "1") return res.redirect("/app");
  const start = await startPilot(db, { userId, stationKey: PILOT_STATION, now: new Date(), flags: pilotFlags(config),
    entryMode: "continue_unassessed", requestKey: randomUUID() });
  res.redirect("/app/lesson-executions/" + start.execution.id);
});
app.use(createApi(db, { config, mediaDir, sms: { sendVerify: async () => { throw new Error("SMS disabled in preview"); } } }));
app.use(vite.middlewares);
const server = app.listen(port, "127.0.0.1", () => {
  console.log("Synthetic Speaking demo:", origin + "/__pilot/fa", origin + "/__pilot/en");
});
const cleanup = setInterval(() => expirePilotAudio(db, new Date()).catch(() => undefined), 60_000);
async function close() {
  clearInterval(cleanup);
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await vite.close();
  await db.close();
  for (const asset of speakingDraft.assets) await unlink(path.join(synthetic, asset.id + ".wav"));
  await rmdir(synthetic);
  await rmdir(mediaDir);
}
process.once("SIGINT", () => void close());
process.once("SIGTERM", () => void close());
