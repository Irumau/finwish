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

/** Encola la búsqueda de ofertas. Mismo jobId por producto = no se duplica mientras hay uno pendiente. */
export async function enqueueRelatedProducts(productId: string, recentlyViewed = true) {
  await relatedProductsQueue.add(
    "related",
    { productId, recentlyViewed },
    { jobId: `related-${productId}`, priority: 5 },
  );
}
