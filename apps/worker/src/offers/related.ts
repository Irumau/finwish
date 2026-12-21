import { OfferSearchService, type ProviderSlot } from "./offer-search.service";
import { rankOffers, type ConvertFn, type RankedOffer, type RankStats } from "./rank";

export type RelatedProductInput = {
  title: string;
  url: string;
  price: number;
  currency: string;
  gtin?: string;
};

export type CountryOutcome = {
  country: string;
  /** false = ningún proveedor pudo responder: se conservan las ofertas ya guardadas en vez de borrarlas. */
  replace: boolean;
  offers: RankedOffer[];
};

/** Ofertas que se guardan por producto y país (las más baratas tras filtrar). */
export const MAX_RELATED_OFFERS = 10;

/**
 * Busca ofertas del producto en cada país con la cadena de proveedores, las une, quita duplicados,
 * las convierte a la moneda del producto y deja las mejores. No toca la base: devuelve el resultado.
 */
export async function computeRelatedOffers(args: {
  product: RelatedProductInput;
  countries: string[];
  slots: ProviderSlot[];
  service: OfferSearchService;
  convert: ConvertFn;
  recentlyViewed: boolean;
  limit?: number;
}): Promise<CountryOutcome[]> {
  const { product, countries, slots, service, convert, recentlyViewed } = args;
  const limit = args.limit ?? MAX_RELATED_OFFERS;
  const outcomes: CountryOutcome[] = [];

  // En serie: pocos países, y así un país lento no dispara muchas búsquedas simultáneas de pago.
  for (const country of countries) {
    const results = await service.search(
      {
        title: product.title,
        ...(product.gtin && { gtin: product.gtin }),
        country,
        mainPrice: product.price,
        mainCurrency: product.currency,
        recentlyViewed,
      },
      slots,
    );

    const replace = results.some((r) => r.source !== "none");
    const seen = new Set<string>();
    const merged = results
      .flatMap((r) => r.offers.map((o) => ({ ...o, providerId: r.providerId })))
      .filter((o) => (seen.has(o.url) ? false : (seen.add(o.url), true)));

    const stats: RankStats = { received: 0, sameStore: 0, noPrice: 0, outOfRange: 0, otherProduct: 0 };
    const ranked = rankOffers(
      merged,
      { price: product.price, currency: product.currency, url: product.url, title: product.title },
      convert,
      undefined,
      stats,
    ).slice(0, limit);
    console.log(
      `[related] ${country}: proveedores ${results.map((r) => `${r.providerId}=${r.source}/${r.offers.length} (${r.reason})`).join(", ")} · ` +
        `descartadas: misma tienda ${stats.sameStore}, sin tasa ${stats.noPrice}, fuera de ±40 % ${stats.outOfRange}, ` +
        `otro producto ${stats.otherProduct} · quedaron ${ranked.length}`,
    );

    outcomes.push({ country, replace, offers: ranked });
  }
  return outcomes;
}
