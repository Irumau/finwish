// IMPORTANTE: config/env va primero. Carga el .env antes de que otros módulos
// (como la conexión a la base) lean process.env.
import { env } from "./config/env";
import { Worker } from "bullmq";
import { QUEUE_NAMES, type RelatedProductsJobData, type UrlScrapeJobData } from "@finwish/shared-types";
import { queueConnection } from "./config/redis";
import { processRelatedProducts } from "./jobs/related-products.job";
import { processUrlScrape } from "./jobs/url-scrape.job";

const urlScrapeWorker = new Worker<UrlScrapeJobData>(
  QUEUE_NAMES.urlScrape,
  (job) => processUrlScrape(job),
  { connection: queueConnection, concurrency: env.SCRAPER_CONCURRENCY },
);

// Pocos en paralelo: cada trabajo puede gastar cuota de pago, y no es urgente.
const relatedProductsWorker = new Worker<RelatedProductsJobData>(
  QUEUE_NAMES.relatedProducts,
  (job) => processRelatedProducts(job),
  { connection: queueConnection, concurrency: 2 },
);
relatedProductsWorker.on("failed", (job, error) => {
  console.warn(`[related] ${job?.id} falló (intento ${job?.attemptsMade}/${job?.opts.attempts}): ${error.message}`);
});
relatedProductsWorker.on("error", (error) => {
  console.error("[related]", error.message);
});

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
  `[worker] escuchando ${QUEUE_NAMES.urlScrape} (concurrencia ${env.SCRAPER_CONCURRENCY}) y ${QUEUE_NAMES.relatedProducts} (países: ${env.OFFERS_COUNTRIES.join(", ") || "ninguno"})`,
);
if (env.SCRAPER_ALLOW_PRIVATE_HOSTS) {
  console.warn(
    "[worker] ATENCIÓN: SCRAPER_ALLOW_PRIVATE_HOSTS activo (solo para pruebas locales): se permite scrapear localhost e IPs privadas.",
  );
}

async function shutdown(signal: string) {
  console.log(`[worker] ${signal} recibido, cerrando...`);
  await Promise.all([urlScrapeWorker.close(), relatedProductsWorker.close()]); // termina los trabajos en curso antes de salir
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
