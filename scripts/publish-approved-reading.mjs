import { openDb } from "../server/db.js";
import { publishApprovedReading, withdrawApprovedReading } from "../server/services/publish-approved-reading.js";

const target = process.env.DATABASE_URL?.trim();
if (!target) throw new Error("Explicit DATABASE_URL required");
const mode = process.argv[2] ?? "--publish";
if (!["--publish","--withdraw"].includes(mode)) throw new Error("Unknown release mode");
const db = await openDb({ databaseUrl: target });
try {
  console.log(await (mode === "--withdraw" ? withdrawApprovedReading(db) : publishApprovedReading(db)));
} catch (error) {
  console.error("Approved reading release failed:", error.code ?? "content conflict");
  process.exitCode = 1;
} finally {
  await db.close();
}
