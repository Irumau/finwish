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

/** Un trabajo fallado se vuelve a intentar recién pasado este tiempo (evita reencolar en cada consulta). */
const RETRY_AFTER_FAIL_MS = 60_000;

/**
 * - "queued": se creó un trabajo nuevo, el worker va a buscar.
 * - "running": ya había uno esperando o corriendo.
 * - "finished": la búsqueda ya terminó hace poco (con o sin resultados): no se repite, el cliente debe dejar de esperar.
 */
export type EnqueueResult = "queued" | "running" | "finished";

/**
 * Mismo jobId por producto: si ya hay uno esperando o en curso, no se duplica.
 *
 * Ojo: BullMQ IGNORA en silencio un `add` cuyo jobId ya existe, aunque ese trabajo ya haya terminado o fallado
 * (los fallidos se conservan 24 h, los terminados 5 min). Por eso un trabajo anterior terminado se borra antes de
 * crear el nuevo, pero solo si ya pasó un rato: si no, una búsqueda sin resultados se repetiría en cada consulta
 * del cliente (cada 5 s) y la pantalla nunca llegaría a decir "no encontramos nada".
 */
export async function enqueueRelatedProducts(productId: string, recentlyViewed = true): Promise<EnqueueResult> {
  const jobId = `related-${productId}`;

  const previous = await relatedProductsQueue.getJob(jobId);
  if (previous) {
    const state = await previous.getState();
    if (state !== "completed" && state !== "failed") return "running";
    const finishedAgo = Date.now() - (previous.finishedOn ?? 0);
    if (state === "completed" || finishedAgo < RETRY_AFTER_FAIL_MS) return "finished";
    await previous.remove().catch(() => undefined); // si otro pedido lo borró primero, no importa
  }

  await relatedProductsQueue.add("related", { productId, recentlyViewed }, { jobId, priority: 5 });
  return "queued";
}
