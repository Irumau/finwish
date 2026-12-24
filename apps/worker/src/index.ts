// IMPORTANTE: config/env va primero. Carga el .env antes de que otros módulos
// (como la conexión a la base) lean process.env.
import { env } from "./config/env";
import { Worker } from "bullmq";
import { QUEUE_NAMES, type EmailJobData, type RelatedProductsJobData, type UrlScrapeJobData } from "@finwish/shared-types";
import type { Job } from "bullmq";
import { queueConnection } from "./config/redis";
import { processEmail } from "./jobs/email.job";
import { processFxSync } from "./jobs/fx-sync.job";
import { processPriceCheck } from "./jobs/price-check.job";
import { processRecurringRecords } from "./jobs/recurring-records.job";
import { processRelatedProducts } from "./jobs/related-products.job";
import { emailQueue } from "./queues/email.queue";
import { maintenanceQueue, registerSchedulers } from "./queues/maintenance.queue";
import { closeLevel2 } from "./scrapers/level2-slots";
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

// Correos (verificación, recuperación de contraseña): son livianos y los espera una persona.
const emailWorker = new Worker<EmailJobData>(QUEUE_NAMES.email, (job) => processEmail(job), {
  connection: queueConnection,
  concurrency: 3,
});
emailWorker.on("failed", (job, error) => {
  // Solo el tipo y el error: nunca el contenido del trabajo (lleva el código).
  console.warn(`[email] ${job?.name} falló (intento ${job?.attemptsMade}/${job?.opts.attempts}): ${error.message}`);
});
emailWorker.on("error", (error) => {
  console.error("[email]", error.message);
});

// Tareas programadas (revisión de precios, tasas de cambio): de a una, no compiten entre sí.
const maintenanceWorker = new Worker(
  QUEUE_NAMES.maintenance,
  async (job: Job) => {
    if (job.name === "price-check") return processPriceCheck();
    if (job.name === "fx-sync") return processFxSync();
    if (job.name === "recurring-records") return processRecurringRecords();
    throw new Error(`Tarea desconocida: ${job.name}`);
  },
  { connection: queueConnection, concurrency: 1 },
);
maintenanceWorker.on("failed", (job, error) => {
  console.warn(`[maintenance] ${job?.name} falló (intento ${job?.attemptsMade}/${job?.opts.attempts}): ${error.message}`);
});
maintenanceWorker.on("error", (error) => {
  console.error("[maintenance]", error.message);
});
registerSchedulers().then(
  () => console.log(`[worker] tareas programadas: price-check "${env.PRICE_CHECK_CRON}", fx-sync "${env.FX_SYNC_CRON}", recurring-records "${env.RECURRING_CRON}" (${env.SCHEDULE_TZ})`),
  (error: Error) => console.error("[worker] no se pudieron registrar las tareas programadas:", error.message),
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
  `[worker] escuchando ${QUEUE_NAMES.urlScrape} (concurrencia ${env.SCRAPER_CONCURRENCY}) y ${QUEUE_NAMES.relatedProducts} (países: ${env.OFFERS_COUNTRIES.join(", ") || "ninguno"})`,
);
console.log(`[worker] ayudante de la PC: ${env.HELPER_MAILBOX ? "se le avisa cuando una tienda no se puede leer" : "sin configurar (faltan UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN)"}`);
if (env.SCRAPER_ALLOW_PRIVATE_HOSTS) {
  console.warn(
    "[worker] ATENCIÓN: SCRAPER_ALLOW_PRIVATE_HOSTS activo (solo para pruebas locales): se permite scrapear localhost e IPs privadas.",
  );
}

async function shutdown(signal: string) {
  console.log(`[worker] ${signal} recibido, cerrando...`);
  await Promise.all([urlScrapeWorker.close(), relatedProductsWorker.close(), emailWorker.close(), maintenanceWorker.close(), maintenanceQueue.close(), emailQueue.close()]); // termina los trabajos en curso antes de salir
  await closeLevel2(); // cierra el Chromium si se llegó a abrir
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
