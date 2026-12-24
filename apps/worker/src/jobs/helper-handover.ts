import { and, eq, isNull } from "drizzle-orm";
import { db, products } from "@finwish/database";
import { env } from "../config/env";
import { knownStore } from "../helper/policy";
import { wakeHelper } from "../helper/wake";
import { enqueueRelatedProducts } from "../queues/related-products.queue";
import { urlScrapeQueue } from "../queues/url-scrape.queue";

// Cuando el servidor no puede leer una tienda, le pasa el producto al ayudante de la PC (src/helper). Mientras tanto
// sigue "leyendo" en pantalla, y nadie tiene que cargar a mano algo que se completa solo unos segundos después.
// Si la PC está apagada se nota enseguida (nadie lo toma) y recién ahí se ofrece completarlo.

/** Lo que tarda en despertar y tomar el producto. */
const CLAIM_MS = 25_000;
/** Lo que puede tardar en leerlo, contando que haya otros delante. */
const DONE_MS = 90_000;

export const canHandOver = (url: string) => env.HELPER_MAILBOX !== null && knownStore(url) !== null;

const checkLater = (productId: string, helperCheck: "claimed" | "done", delay: number) =>
  urlScrapeQueue.add("helper-check", { productId, helperCheck }, { delay, priority: 1, jobId: `helper-${helperCheck}-${productId}-${Date.now()}` });

/** Deja el producto en manos del ayudante. Devuelve false si no se le pudo avisar. */
export async function handOver(productId: string): Promise<boolean> {
  // Sin `lastScrapedAt` = todavía no lo tomó nadie (el ayudante lo completa al tomarlo)
  await db
    .update(products)
    .set({ lastScrapedAt: null, updatedAt: new Date() })
    .where(and(eq(products.id, productId), eq(products.scrapeStatus, "PENDING")));
  await checkLater(productId, "claimed", CLAIM_MS); // antes de avisar: si esto fallara, el producto no queda esperando para siempre
  if (!env.HELPER_MAILBOX) return false;
  const problem = await wakeHelper(env.HELPER_MAILBOX);
  if (problem) console.warn(`[ayudante] no se le pudo avisar: ${problem}`);
  return problem === null;
}

export async function checkHelper(productId: string, step: "claimed" | "done") {
  const [product] = await db.select().from(products).where(eq(products.id, productId));
  if (!product) return { skipped: "producto inexistente" };
  if (product.scrapeStatus === "COMPLETED") {
    // El ayudante no busca ofertas: se piden acá
    await enqueueRelatedProducts(productId).catch((error: Error) => console.warn("[ayudante] no se pudo encolar la búsqueda de ofertas:", error.message));
    return { status: "COMPLETED" };
  }
  if (product.scrapeStatus !== "PENDING") return { status: product.scrapeStatus };

  if (step === "claimed" && product.lastScrapedAt !== null) {
    await checkLater(productId, "done", DONE_MS);
    return { status: "PENDING" };
  }
  const now = new Date();
  await db
    .update(products)
    .set({ scrapeStatus: "NEEDS_MANUAL_INPUT", lastScrapedAt: now, updatedAt: now })
    .where(and(eq(products.id, productId), eq(products.scrapeStatus, "PENDING"), step === "claimed" ? isNull(products.lastScrapedAt) : undefined));
  console.warn(`[ayudante] ${product.url} -> NEEDS_MANUAL_INPUT (${step === "claimed" ? "la PC no respondió" : "no terminó a tiempo"})`);
  return { status: "NEEDS_MANUAL_INPUT" };
}
