import { and, desc, eq, ne } from "drizzle-orm";
import { db, products, productPriceHistory, type Product } from "@finwish/database";
import { isComplete, type ScrapeData } from "../scrapers/level1-http.scraper";
import { planPriceUpdate, sameCurrency } from "../scrapers/price-update";

// Guardado de lo leído en una tienda. Lo comparten el worker y el ayudante de la PC (src/helper), así que acá
// no se usa Redis: el ayudante solo llega a la base.

/**
 * Primera lectura de un producto. Devuelve cómo quedó, o null si mientras tanto otro proceso ya lo había resuelto.
 * `keepWaiting`: si faltan datos, el producto sigue "leyendo" en vez de pasar a completarse a mano.
 */
export async function saveFirstRead(
  productId: string,
  data: ScrapeData,
  options: { keepWaiting?: boolean } = {},
): Promise<"COMPLETED" | "NEEDS_MANUAL_INPUT" | "PENDING" | null> {
  const now = new Date();
  const { title, imageUrl, storeName, price, currency, gtin, model } = data;
  const hasPrice = price !== undefined && currency !== undefined;
  const status = isComplete(data) ? "COMPLETED" : options.keepWaiting ? "PENDING" : "NEEDS_MANUAL_INPUT";

  const saved = await db
    .update(products)
    .set({
      // Solo se pisa lo que se obtuvo: un dato faltante no borra uno que ya existía
      ...(title !== undefined && { title }),
      ...(imageUrl !== undefined && { imageUrl }),
      ...(storeName !== undefined && { storeName }),
      ...(gtin !== undefined && { gtin }),
      ...(model !== undefined && { model }),
      ...(hasPrice && { currentPrice: price.toFixed(2), currency }),
      scrapeStatus: status,
      lastScrapedAt: status === "PENDING" ? null : now,
      updatedAt: now,
    })
    // El servidor y el ayudante de la PC pueden leerlo a la vez: el que llega segundo no pisa lo que ya está completo
    .where(and(eq(products.id, productId), ne(products.scrapeStatus, "COMPLETED")))
    .returning({ id: products.id });
  if (saved.length === 0) return null;

  // Primer punto del historial de precios (los re-chequeos diarios agregan los siguientes)
  if (hasPrice) await db.insert(productPriceHistory).values({ productId, price: price.toFixed(2), currency });
  return status;
}

/**
 * Precio nuevo de un producto que ya estaba resuelto. Devuelve si cambió lo bastante como para buscar ofertas otra vez,
 * o null si vino en otra moneda: en ese caso el producto queda como estaba.
 */
export async function saveRecheck(
  product: Product,
  data: ScrapeData & { price: number; currency: string },
): Promise<{ significantChange: boolean } | null> {
  const { price, currency } = data;
  if (!sameCurrency(product, currency)) return null;
  const [last] = await db
    .select({ price: productPriceHistory.price, recordedAt: productPriceHistory.recordedAt })
    .from(productPriceHistory)
    .where(eq(productPriceHistory.productId, product.id))
    .orderBy(desc(productPriceHistory.recordedAt))
    .limit(1);

  const now = new Date();
  const plan = planPriceUpdate({
    oldPrice: product.currentPrice === null ? null : Number(product.currentPrice),
    newPrice: price,
    lastPoint: last ? { price: Number(last.price), recordedAt: last.recordedAt ?? new Date(0) } : null,
    now,
  });

  await db
    .update(products)
    .set({
      currentPrice: price.toFixed(2),
      currency,
      // Productos guardados antes de que se leyeran los códigos: se completan acá, sin pisar los que ya están
      gtin: product.gtin ?? data.gtin ?? null,
      model: product.model ?? data.model ?? null,
      lastScrapedAt: now,
      updatedAt: now,
    })
    .where(eq(products.id, product.id));
  if (plan.insertPoint) {
    await db.insert(productPriceHistory).values({ productId: product.id, price: price.toFixed(2), currency });
  }
  return { significantChange: plan.significantChange };
}
