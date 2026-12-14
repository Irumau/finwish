import type { RawOffer } from "../providers/types";

export type OfferWithProvider = RawOffer & { providerId: string };
export type RankedOffer = OfferWithProvider & {
  priceInMainCurrency: number;
  /** (oferta − original) / original. −0.12 = 12 % más barata. */
  diffPct: number;
};

/** Convierte un monto entre monedas; devuelve null si no hay tasa. */
export type ConvertFn = (amount: number, from: string, to: string) => number | null;

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

/**
 * Une las ofertas de todos los proveedores y deja las útiles (TRD 2.4):
 *  - convierte cada precio a la moneda del producto original para poder compararlos;
 *  - descarta las que difieren más de ±40 % (casi seguro es otro producto o un accesorio);
 *  - descarta las de la misma tienda que el producto original;
 *  - ordena de la más barata a la más cara respecto al original.
 */
export function rankOffers(
  offers: OfferWithProvider[],
  main: { price: number; currency: string; url?: string },
  convert: ConvertFn,
  maxVariance = 0.4,
): RankedOffer[] {
  const mainHost = main.url ? host(main.url) : "";
  const ranked: RankedOffer[] = [];

  for (const offer of offers) {
    if (mainHost && host(offer.url) === mainHost) continue;
    const priceInMain =
      offer.currency === main.currency ? offer.price : convert(offer.price, offer.currency, main.currency);
    if (priceInMain === null || !Number.isFinite(priceInMain) || priceInMain <= 0) continue;

    const diffPct = (priceInMain - main.price) / main.price;
    if (Math.abs(diffPct) > maxVariance) continue;
    ranked.push({ ...offer, priceInMainCurrency: Math.round(priceInMain * 100) / 100, diffPct });
  }
  return ranked.sort((a, b) => a.diffPct - b.diffPct);
}
