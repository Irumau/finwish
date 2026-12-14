import type { RawOffer } from "../providers/types";
import { classifyMatch, type MatchLevel } from "./similarity";

export type OfferWithProvider = RawOffer & { providerId: string };
export type RankedOffer = OfferWithProvider & {
  priceInMainCurrency: number;
  /** (oferta − original) / original. −0.12 = 12 % más barata. */
  diffPct: number;
  /** exact = mismo producto · similar = alternativa parecida. */
  match: MatchLevel;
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

/** Dominio de la tienda de una oferta: el del enlace, y también el nombre si es un dominio (Google Shopping enlaza a Google, no a la tienda). */
const storeHosts = (offer: RawOffer): string[] => {
  const hosts = [host(offer.url)];
  const name = offer.storeName.trim().toLowerCase().replace(/^www\./, "");
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name)) hosts.push(name);
  return hosts.filter(Boolean);
};

/** Mismo sitio o uno es subdominio del otro (articulo.mercadolibre.com.ar ~ mercadolibre.com.ar). */
const sameSite = (a: string, b: string) => a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);

/**
 * Une las ofertas de todos los proveedores y deja las útiles (TRD 2.4):
 *  - convierte cada precio a la moneda del producto original para poder compararlos;
 *  - descarta las que difieren más de ±40 % (casi seguro es otro producto o un accesorio);
 *  - descarta las de la misma tienda que el producto original;
 *  - si se conoce el título del original, descarta las que son OTRO producto y marca el resto como
 *    "exact" (mismo producto) o "similar" (alternativa parecida);
 *  - ordena de la más barata a la más cara respecto al original.
 */
export function rankOffers(
  offers: OfferWithProvider[],
  main: { price: number; currency: string; url?: string; title?: string },
  convert: ConvertFn,
  maxVariance = 0.4,
): RankedOffer[] {
  const mainHost = main.url ? host(main.url) : "";
  const ranked: RankedOffer[] = [];

  for (const offer of offers) {
    if (mainHost && storeHosts(offer).some((h) => sameSite(h, mainHost))) continue;
    const priceInMain =
      offer.currency === main.currency ? offer.price : convert(offer.price, offer.currency, main.currency);
    if (priceInMain === null || !Number.isFinite(priceInMain) || priceInMain <= 0) continue;

    const diffPct = (priceInMain - main.price) / main.price;
    if (Math.abs(diffPct) > maxVariance) continue;

    // Sin título del original no se puede comparar: se deja pasar como "similar".
    const match = main.title ? classifyMatch(main.title, offer.title) : "similar";
    if (!match) continue;

    ranked.push({ ...offer, priceInMainCurrency: Math.round(priceInMain * 100) / 100, diffPct, match });
  }
  return ranked.sort((a, b) => a.diffPct - b.diffPct);
}
