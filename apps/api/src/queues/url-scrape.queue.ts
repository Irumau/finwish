import { Queue } from "bullmq";
import { QUEUE_NAMES, type UrlScrapeJobData } from "@finwish/shared-types";
import { queueConnection } from "./connection";

/**
 * Cola url-scrape-queue (TRD 2.3): prioridad alta, 3 intentos con backoff
 * exponencial desde 2 s. La API solo ENCOLA; el procesamiento es del worker.
 */
export const urlScrapeQueue = new Queue<UrlScrapeJobData>(QUEUE_NAMES.urlScrape, {
  connection: queueConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: { age: 3600 }, // los trabajos terminados se conservan 1 hora
    removeOnFail: { age: 24 * 3600 }, // los fallidos, 24 horas (para diagnosticar)
  },
});

// Sin este listener, un error de conexión con Redis tumbaría el proceso.
urlScrapeQueue.on("error", (error) => {
  console.error("[queue:url-scrape]", error.message);
});

/**
 * Encola el scraping de un producto. El jobId fijo evita duplicados: si dos usuarios
 * agregan la misma URL a la vez, BullMQ ignora el segundo trabajo con el mismo id.
 */
export async function enqueueUrlScrape(productId: string) {
  await urlScrapeQueue.add(
    "scrape",
    { productId },
    { jobId: `scrape-${productId}`, priority: 1 },
  );
}

/**
 * Reintento manual de un producto que quedó en NEEDS_MANUAL_INPUT/FAILED.
 * Necesita un jobId distinto: el trabajo anterior sigue en Redis 1 hora (removeOnComplete) y,
 * con el mismo id, BullMQ ignoraría el nuevo en silencio. El riesgo de duplicados lo cubre
 * la ruta, que solo encola tras pasar el producto a PENDING con un UPDATE atómico.
 */
export async function enqueueUrlScrapeRetry(productId: string) {
  await urlScrapeQueue.add(
    "scrape",
    { productId },
    { jobId: `scrape-${productId}-retry-${Date.now()}`, priority: 1 },
  );
}
