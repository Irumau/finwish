import type { RawOffer } from "../providers/types";

const MAX_PRICE = 9_999_999_999.99; // límite de numeric(12,2)
const MAX_OFFERS = 20;

/**
 * La respuesta de un proveedor es dato externo: puede traer precios absurdos, URLs raras o
 * campos enormes. Aquí se descarta lo inválido y se recorta lo demás ANTES de guardar.
 */
export function sanitizeOffers(raw: unknown): RawOffer[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: RawOffer[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;

    const price = typeof o.price === "number" ? Math.round(o.price * 100) / 100 : NaN;
    const currency = typeof o.currency === "string" ? o.currency.trim().toUpperCase() : "";
    const title = typeof o.title === "string" ? o.title.replace(/\s+/g, " ").trim().slice(0, 500) : "";
    const storeName =
      typeof o.storeName === "string" ? o.storeName.replace(/\s+/g, " ").trim().slice(0, 100) : "";
    if (!Number.isFinite(price) || price <= 0 || price > MAX_PRICE) continue;
    if (!/^[A-Z]{3}$/.test(currency) || !title || !storeName) continue;

    let url: string;
    try {
      const parsed = new URL(String(o.url));
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      url = parsed.toString();
      if (url.length > 2048) continue;
    } catch {
      continue;
    }
    if (seen.has(url)) continue; // la misma publicación repetida
    seen.add(url);

    let imageUrl: string | undefined;
    if (typeof o.imageUrl === "string") {
      try {
        const img = new URL(o.imageUrl);
        if ((img.protocol === "http:" || img.protocol === "https:") && img.toString().length <= 2048) {
          imageUrl = img.toString();
        }
      } catch {
        /* imagen inválida: se omite */
      }
    }

    out.push({ storeName, title, url, price, currency, ...(imageUrl && { imageUrl }) });
    if (out.length >= MAX_OFFERS) break;
  }
  return out;
}
