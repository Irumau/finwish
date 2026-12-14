import { eq } from "drizzle-orm";
import { db, offerSearches, productOffers } from "@finwish/database";
import type { CachedSearch } from "./policy";
import type { SearchCacheStore } from "./stores";

/** Capa DURABLE del caché, en PostgreSQL. Sobrevive a reinicios de Redis. */
export class DbSearchCache implements SearchCacheStore {
  async get(key: string): Promise<CachedSearch | null> {
    const [row] = await db.select().from(offerSearches).where(eq(offerSearches.cacheKey, key));
    if (!row) return null;
    const offers = await db.select().from(productOffers).where(eq(productOffers.searchKey, key));

    return {
      provider: row.provider,
      country: row.country,
      query: row.query,
      status: row.status,
      searchedAt: row.searchedAt.getTime(),
      mainPrice: row.mainPrice === null ? null : Number(row.mainPrice),
      mainCurrency: row.mainCurrency,
      offers: offers.map((o) => ({
        storeName: o.storeName,
        title: o.title,
        url: o.url,
        price: Number(o.price),
        currency: o.currency,
        ...(o.imageUrl && { imageUrl: o.imageUrl }),
      })),
    };
  }

  async set(key: string, entry: CachedSearch): Promise<void> {
    // Transacción: o se guarda la búsqueda COMPLETA con sus ofertas, o nada (sin estados a medias).
    await db.transaction(async (tx) => {
      const values = {
        provider: entry.provider,
        country: entry.country,
        query: entry.query,
        status: entry.status,
        mainPrice: entry.mainPrice === null ? null : entry.mainPrice.toFixed(2),
        mainCurrency: entry.mainCurrency,
        searchedAt: new Date(entry.searchedAt),
      };
      await tx
        .insert(offerSearches)
        .values({ cacheKey: key, ...values })
        .onConflictDoUpdate({ target: offerSearches.cacheKey, set: values });

      await tx.delete(productOffers).where(eq(productOffers.searchKey, key)); // se reemplazan las viejas
      if (entry.offers.length > 0) {
        await tx.insert(productOffers).values(
          entry.offers.map((o) => ({
            searchKey: key,
            storeName: o.storeName,
            title: o.title,
            url: o.url,
            imageUrl: o.imageUrl ?? null,
            price: o.price.toFixed(2),
            currency: o.currency,
          })),
        );
      }
    });
  }
}
