import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import { listMigrations } from "../server/migrate.js";
import { seedSpeakingDraft } from "../server/curriculum/content.js";
import { insert, migrationsDir, newUser } from "./test-helpers.js";

it("applies 024 to a synthetic 023 database without changing legacy history", async () => {
  const db = new PGlite();
  try {
    await db.waitReady;
    const migrations = await listMigrations(migrationsDir);
    const newMigration = migrations.find((migration) => migration.version === "024_curriculum_foundation");
    for (const migration of migrations.filter((entry) => entry.version < newMigration.version)) {
      const sql = await readFile(migration.path, "utf8");
      await db.transaction((tx) => tx.exec(sql));
    }

    const user = await newUser(db);
    const { rows: nodes } = await db.query("select id from path_nodes where chapter_key = 'c2' and sort = 1");
    const nodeId = nodes[0].id;
    const completedAt = new Date("2026-10-12T10:00:00Z");
    await insert(db, "lesson_runs", { user_id: user.id, node_id: nodeId, stage: "review", practice: "topic", completed_at: completedAt });
    await insert(db, "path_node_progress", { user_id: user.id, node_id: nodeId, state: "done" });
    await insert(db, "xp_ledger", { user_id: user.id, activity_type: "lesson", source_id: nodeId, base_xp: 3, total_xp: 3 });
    const badge = await insert(db, "badge_definitions", { key: "synthetic-badge", title_fa: "نمونه", title_en: "Synthetic badge", category: "special" });
    await insert(db, "badge_unlocks", { user_id: user.id, badge_id: badge.id, source_type: "lesson", source_id: nodeId });

    const tables = ["lesson_runs", "path_nodes", "path_node_progress", "xp_ledger", "badge_definitions", "badge_unlocks"];
    const snapshot = () => Promise.all(tables.map(async (table) => (await db.query(`select * from ${table} order by 1, 2`)).rows));
    const before = await snapshot();
    const sql = await readFile(newMigration.path, "utf8");
    await db.transaction((tx) => tx.exec(sql));
    await seedSpeakingDraft(db);

    expect(await snapshot()).toEqual(before);
    expect(before[1]).toHaveLength(15);
    expect((await db.query("select count(*)::int as n from curriculum_executions")).rows[0].n).toBe(0);
    expect((await db.query("select count(*)::int as n from curriculum_speaking_evidence")).rows[0].n).toBe(0);
    expect((await db.query("select published_at from curriculum_lesson_versions")).rows).toEqual([{ published_at: null }]);
  } finally {
    await db.close();
  }
}, 60_000);
