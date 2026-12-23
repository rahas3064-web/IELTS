import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { applyMigrations } from "../server/migrate.js";
import { seedSpeakingDraft } from "../server/curriculum/content.js";

// Deliberately ignore environment and CLI database arguments. No persistent database target.
const db = new PGlite();
try {
  await db.waitReady;
  const directory = fileURLToPath(new URL("../db/migrations/", import.meta.url));
  const migration = await applyMigrations(db, directory);
  await seedSpeakingDraft(db);
  await seedSpeakingDraft(db);
  const { rows } = await db.query(
    `select lesson_key, version, published_at is null as draft,
        jsonb_array_length(content->'assets') as pending_audio,
        (select count(*)::int from curriculum_station_mappings) as draft_mappings
      from curriculum_lesson_versions`,
  );
  if (rows.length !== 1 || !rows[0].draft || rows[0].pending_audio !== 5 || rows[0].draft_mappings !== 6) {
    throw new Error("Unexpected isolated curriculum draft");
  }
  console.log(JSON.stringify({ database: "PGlite memory only", migration: migration.applied.find((name) => name.startsWith("024_")), ...rows[0] }));
} finally {
  await db.close();
}
