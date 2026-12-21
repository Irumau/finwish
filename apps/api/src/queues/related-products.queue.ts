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

/**
 * Un trabajo terminado (bien o mal) no se repite antes de este tiempo: evita reencolar en cada consulta del cliente
 * (que pregunta cada 5 s). Pasado el tiempo, se puede volver a buscar.
 */
const RETRY_AFTER_MS = 60_000;

/**
 * - "queued": se creó un trabajo nuevo, el worker va a buscar.
 * - "running": ya había uno esperando o corriendo.
 * - "finished": la búsqueda terminó hace menos de un minuto (con o sin resultados): el cliente debe dejar de esperar.
 */
export type EnqueueResult = "queued" | "running" | "finished";

/**
 * Mismo jobId por producto: si ya hay uno esperando o en curso, no se duplica.
 *
 * Ojo: BullMQ IGNORA en silencio un `add` cuyo jobId ya existe, aunque ese trabajo ya haya terminado o fallado.
 * Y los trabajos terminados NO se borran solos a los 5 minutos: BullMQ los limpia cuando termina otro trabajo de la
 * cola, así que pueden quedar guardados mucho más. Por eso se decide por la HORA EN QUE TERMINÓ, no por su estado:
 * si terminó hace poco, se responde "finished"; si hace rato, se lo borra y se crea uno nuevo.
 */
export async function enqueueRelatedProducts(productId: string, recentlyViewed = true): Promise<EnqueueResult> {
  const jobId = `related-${productId}`;

  const previous = await relatedProductsQueue.getJob(jobId);
  if (previous) {
    const state = await previous.getState();
    if (state !== "completed" && state !== "failed") return "running";
    if (Date.now() - (previous.finishedOn ?? 0) < RETRY_AFTER_MS) return "finished";
    await previous.remove().catch(() => undefined); // si otro pedido lo borró primero, no importa
  }

  await relatedProductsQueue.add("related", { productId, recentlyViewed }, { jobId, priority: 5 });
  return "queued";
}
