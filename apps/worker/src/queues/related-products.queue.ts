import { Queue } from "bullmq";
import { QUEUE_NAMES, type RelatedProductsJobData } from "@finwish/shared-types";
import { queueConnection } from "../config/redis";

/**
 * Cola related-products-queue: buscar ofertas más baratas de un producto. Prioridad baja
 * (el scraping de lo que el usuario acaba de agregar va primero). Pocos intentos: los errores
 * de los proveedores ya se guardan y se reintentan solos por la política del caché.
 */
export const relatedProductsQueue = new Queue<RelatedProductsJobData>(QUEUE_NAMES.relatedProducts, {
  connection: queueConnection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: "exponential", delay: 30_000 },
    removeOnComplete: { age: 300 }, // 5 min: evita duplicados inmediatos pero permite recalcular después
    removeOnFail: { age: 24 * 3600 },
  },
});

relatedProductsQueue.on("error", (error) => {
  console.error("[queue:related-products]", error.message);
});

/**
 * Encola la búsqueda de ofertas. Mismo jobId por producto = no se duplica mientras hay uno esperando o en curso.
 * BullMQ ignora en silencio un `add` con un jobId que ya existe (aunque el trabajo ya haya terminado o fallado),
 * así que un trabajo anterior terminado se borra antes de crear el nuevo. (Igual que en la copia de la API.)
 */
export async function enqueueRelatedProducts(productId: string, recentlyViewed = true) {
  const jobId = `related-${productId}`;

  const previous = await relatedProductsQueue.getJob(jobId);
  if (previous) {
    const state = await previous.getState();
    if (state !== "completed" && state !== "failed") return;
    await previous.remove().catch(() => undefined);
  }

  await relatedProductsQueue.add("related", { productId, recentlyViewed }, { jobId, priority: 5 });
}
