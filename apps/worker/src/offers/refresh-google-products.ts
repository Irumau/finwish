import { createHash } from "node:crypto";
import { trySendPriceAlerts } from "../alerts/price-alerts";
import { desc, eq } from "drizzle-orm";
import { db, productPriceHistory, products } from "@finwish/database";
import { isGoogleShoppingUrl, productIdentity } from "@finwish/shared-types";

type SeenOffer = { url: string; price: number; currency: string; imageUrl?: string | undefined };

/**
 * Los productos guardados desde una oferta tienen como enlace la ficha de Google Shopping: el chequeo diario no puede
 * leerlos. Pero cada vez que una búsqueda de ofertas vuelve a ver ese mismo producto (misma identidad, ver
 * `productIdentity`) se aprovecha para refrescar su precio con lo que Google muestra hoy.
 * Solo se actualiza si la moneda coincide (el mismo producto en otro mercado puede tener otra moneda y otro precio).
 * Devuelve cuántos productos se refrescaron. Un fallo acá nunca debe romper la búsqueda de ofertas.
 */
export async function refreshGoogleProducts(offers: SeenOffer[]): Promise<number> {
  let refreshed = 0;
  const done = new Set<string>();
  for (const offer of offers) {
    if (!isGoogleShoppingUrl(offer.url)) continue;
    let urlHash: string;
    try {
      urlHash = createHash("sha256").update(productIdentity(offer.url)).digest("hex");
    } catch {
      continue;
    }
    if (done.has(urlHash)) continue;
    done.add(urlHash);

    const [product] = await db.select().from(products).where(eq(products.urlHash, urlHash));
    if (!product || product.currency !== offer.currency || !(offer.price > 0)) continue;

    const now = new Date();
    const changed = product.currentPrice === null || Number(product.currentPrice) !== offer.price;
    await db
      .update(products)
      .set({
        currentPrice: offer.price.toFixed(2),
        lastScrapedAt: now,
        updatedAt: now,
        ...(product.imageUrl === null && offer.imageUrl ? { imageUrl: offer.imageUrl } : {}),
      })
      .where(eq(products.id, product.id));

    if (changed) {
      const [last] = await db
        .select({ price: productPriceHistory.price })
        .from(productPriceHistory)
        .where(eq(productPriceHistory.productId, product.id))
        .orderBy(desc(productPriceHistory.recordedAt))
        .limit(1);
      if (!last || Number(last.price) !== offer.price) {
        await db.insert(productPriceHistory).values({ productId: product.id, price: offer.price.toFixed(2), currency: offer.currency });
      }
    }
    await trySendPriceAlerts(product.id);
    refreshed++;
  }
  return refreshed;
}
