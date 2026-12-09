import { ensureSchemaAndSeed, pool } from "../config/db.js";

async function main(): Promise<void> {
  await ensureSchemaAndSeed();
  console.log("MySQL schema initialized and sample data verified.");
  await pool.end();
}

main().catch((err: unknown) => {
  console.error("Database initialization failed:", err);
  process.exit(1);
});
