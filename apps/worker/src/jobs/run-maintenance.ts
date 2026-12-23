// Corre UNA tarea programada ahora mismo, sin esperar al cron. Para pruebas manuales.
// Uso (raíz del monorepo):
//   pnpm --filter @finwish/worker maintenance:run fx-sync
//   pnpm --filter @finwish/worker maintenance:run price-check
//   pnpm --filter @finwish/worker maintenance:run recurring-records   (anota los que se repiten y ya vencieron)
//   pnpm --filter @finwish/worker maintenance:run price-alerts   (avisos con los precios ya guardados)
import "../config/env"; // primero: carga el .env
import { pool } from "@finwish/database";
import { redis } from "../config/redis-client";

const task = process.argv[2];
try {
  if (task === "fx-sync") {
    console.log("resultado:", await (await import("./fx-sync.job")).processFxSync());
  } else if (task === "recurring-records") {
    console.log("resultado:", await (await import("./recurring-records.job")).processRecurringRecords());
  } else if (task === "price-check") {
    console.log("resultado:", await (await import("./price-check.job")).processPriceCheck());
    await (await import("../queues/url-scrape.queue")).urlScrapeQueue.close();
  } else if (task === "price-alerts") {
    console.log("resultado:", await (await import("../alerts/price-alerts")).sendAllPriceAlerts());
    await (await import("../queues/email.queue")).emailQueue.close();
  } else {
    console.error("Uso: pnpm --filter @finwish/worker maintenance:run <fx-sync | recurring-records | price-check | price-alerts>");
    process.exitCode = 1;
  }
} catch (error) {
  console.error("ERROR:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
await redis.quit();
await pool.end();
