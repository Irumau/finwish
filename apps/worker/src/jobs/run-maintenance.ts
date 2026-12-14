// Corre UNA tarea programada ahora mismo, sin esperar al cron. Para pruebas manuales.
// Uso (raíz del monorepo):
//   pnpm --filter @finwish/worker maintenance:run fx-sync
//   pnpm --filter @finwish/worker maintenance:run price-check
import "../config/env"; // primero: carga el .env
import { pool } from "@finwish/database";
import { redis } from "../config/redis-client";

const task = process.argv[2];
try {
  if (task === "fx-sync") {
    console.log("resultado:", await (await import("./fx-sync.job")).processFxSync());
  } else if (task === "price-check") {
    console.log("resultado:", await (await import("./price-check.job")).processPriceCheck());
    await (await import("../queues/url-scrape.queue")).urlScrapeQueue.close();
  } else {
    console.error("Uso: pnpm --filter @finwish/worker maintenance:run <fx-sync | price-check>");
    process.exitCode = 1;
  }
} catch (error) {
  console.error("ERROR:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
await redis.quit();
await pool.end();
