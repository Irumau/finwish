import { Queue } from "bullmq";
import { QUEUE_NAMES, type RelatedProductsJobData } from "@finwish/shared-types";
import { queueConnection } from "./connection";

/**
 * Cola related-products-queue: la API solo ENCOLA (el worker busca las ofertas). Debe tener las
 * mismas opciones por defecto que la del worker, porque el trabajo se crea desde aquí.
 */
export const relatedProductsQueue = new Queue<RelatedProductsJobData>(QUEUE_NAMES.relatedProducts, {
  connection: queueConnection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: "exponential", delay: 30_000 },
    removeOnComplete: { age: 300 },
    removeOnFail: { age: 24 * 3600 },
  },
});

relatedProductsQueue.on("error", (error) => {
  console.error("[queue:related-products]", error.message);
});

/** Mismo jobId por producto: si ya hay uno pendiente, no se duplica. */
export async function enqueueRelatedProducts(productId: string, recentlyViewed = true) {
  await relatedProductsQueue.add(
    "related",
    { productId, recentlyViewed },
    { jobId: `related-${productId}`, priority: 5 },
  );
}
