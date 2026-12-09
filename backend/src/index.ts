import { createApp } from "./app.js";
import { ensureSchemaAndSeed } from "./config/db.js";
import { env } from "./config/env.js";

async function startServer(): Promise<void> {
  await ensureSchemaAndSeed();

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`API server listening on http://localhost:${env.port}`);
  });
}

startServer().catch((err: unknown) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
