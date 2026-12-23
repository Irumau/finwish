import { OfferSearchService, type ProviderSlot } from "./offer-search.service";
import { rankOffers, type ConvertFn, type DropReason, type RankedOffer, type RankStats } from "./rank";
import { namesOtherModel } from "./similarity";

export type RelatedProductInput = {
  title: string;
  url: string;
  price: number;
  currency: string;
  gtin?: string;
  model?: string;
};

export type CountryOutcome = {
  country: string;
  /** false = ningún proveedor pudo responder: se conservan las ofertas ya guardadas en vez de borrarlas. */
  replace: boolean;
  offers: RankedOffer[];
  /** Cuántas ofertas llegaron y cuántas descartó cada filtro (para explicarle al usuario por qué no hay alternativas). */
  stats: RankStats;
};

/** Ofertas que se guardan por producto y país (primero las del mismo producto, después las más baratas). */
export const MAX_RELATED_OFFERS = 10;

/** Máximo de ofertas descartadas que se detallan en el log por país. */
const MAX_LOGGED_DROPS = 40;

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
    const stats: RankStats = { received: 0, sameStore: 0, noPrice: 0, outOfRange: 0, otherProduct: 0 };
    const seen = new Set<string>();
    const log: string[] = [];
    let replace = false;
    let withPhoto = 0;
    const dropped: string[] = [];
    const onDrop = (o: { storeName: string; price: number; currency: string; title: string }, reason: DropReason, diff?: number) => {
      if (dropped.length >= MAX_LOGGED_DROPS) return;
      const gap = diff === undefined ? "" : ` (${diff >= 0 ? "+" : ""}${Math.round(diff * 100)} %)`;
      dropped.push(`    - ${reason.padEnd(13)} ${o.storeName} | ${o.price} ${o.currency}${gap} | ${o.title.slice(0, 80)}`);
    };

    const searchAndRank = async (gtin?: string) => {
      const results = await service.search(
        {
          title: product.title,
          ...(product.model && { model: product.model }),
          ...(gtin && { gtin }),
          country,
          mainPrice: product.price,
          mainCurrency: product.currency,
          recentlyViewed,
        },
        slots,
      );
      replace ||= results.some((r) => r.source !== "none");
      log.push(...results.map((r) => `${r.providerId}${gtin ? " por código" : ""}=${r.source}/${r.offers.length} (${r.reason})`));
      const fresh = results
        .flatMap((r) => r.offers.map((o) => ({ ...o, providerId: r.providerId })))
        .filter((o) => (seen.has(o.url) ? false : (seen.add(o.url), true)));
      withPhoto += fresh.filter((o) => o.imageUrl).length;
      return rankOffers(
        fresh,
        { price: product.price, currency: product.currency, url: product.url, title: product.title, ...(product.model && { model: product.model }) },
        convert,
        undefined,
        stats,
        onDrop,
      );
    };

    const found = await searchAndRank();
    // Por código de barras se busca solo si el título no encontró el mismo producto: es otra búsqueda y gasta cuota.
    if (product.gtin && !found.some((o) => o.match === "exact")) {
      const byCode = await searchAndRank(product.gtin);
      // El buscador la relacionó con el código Y el título se parece: es el mismo producto, salvo que nombre otro modelo
      found.push(
        ...byCode.map((o) => (namesOtherModel(product.title, o.title, product.model) ? o : { ...o, match: "exact" as const })),
      );
    }

    // Al recortar, primero las del mismo producto; después se ordenan todas por precio
    const byPrice = (a: RankedOffer, b: RankedOffer) => a.diffPct - b.diffPct;
    const ranked = [
      ...found.filter((o) => o.match === "exact").sort(byPrice),
      ...found.filter((o) => o.match !== "exact").sort(byPrice),
    ]
      .slice(0, limit)
      .sort(byPrice);
    console.log(
      `[related] ${country}: proveedores ${log.join(", ")} · ` +
        `descartadas: misma tienda ${stats.sameStore}, sin tasa ${stats.noPrice}, fuera de ±40 % ${stats.outOfRange}, ` +
        `otro producto ${stats.otherProduct} · quedaron ${ranked.length} (con foto ${ranked.filter((o) => o.imageUrl).length}; ` +
        `de las recibidas, con foto ${withPhoto}/${stats.received})`,
    );
    // Cuando no queda ninguna, se detalla cada oferta descartada y el motivo (sirve para ajustar los filtros).
    if (ranked.length === 0 && dropped.length > 0) console.log(`[related] ${country}: descartadas en detalle\n${dropped.join("\n")}`);

    outcomes.push({ country, replace, offers: ranked, stats });
  }
  return outcomes;
}
