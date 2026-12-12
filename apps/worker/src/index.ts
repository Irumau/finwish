// IMPORTANTE: config/env va primero. Carga el .env antes de que otros módulos
// (como la conexión a la base) lean process.env.
import { env } from "./config/env";
import { Worker } from "bullmq";
import { QUEUE_NAMES, type UrlScrapeJobData } from "@finwish/shared-types";
import { queueConnection } from "./config/redis";
import { processUrlScrape } from "./jobs/url-scrape.job";

const urlScrapeWorker = new Worker<UrlScrapeJobData>(
  QUEUE_NAMES.urlScrape,
  (job) => processUrlScrape(job),
  { connection: queueConnection, concurrency: env.SCRAPER_CONCURRENCY },
);

urlScrapeWorker.on("completed", (job) => {
  console.log(`[worker] ${job.id} completado`);
});
urlScrapeWorker.on("failed", (job, error) => {
  console.warn(
    `[worker] ${job?.id} falló (intento ${job?.attemptsMade}/${job?.opts.attempts}): ${error.message}`,
  );
});
// Sin este listener, un error de conexión con Redis tumbaría el proceso.
urlScrapeWorker.on("error", (error) => {
  console.error("[worker]", error.message);
});

console.log(
  `[worker] escuchando ${QUEUE_NAMES.urlScrape} (concurrencia ${env.SCRAPER_CONCURRENCY})`,
);
if (env.SCRAPER_ALLOW_PRIVATE_HOSTS) {
  console.warn(
    "[worker] ATENCIÓN: SCRAPER_ALLOW_PRIVATE_HOSTS activo (solo para pruebas locales): se permite scrapear localhost e IPs privadas.",
  );
}

async function shutdown(signal: string) {
  console.log(`[worker] ${signal} recibido, cerrando...`);
  await urlScrapeWorker.close(); // termina los trabajos en curso antes de salir
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
