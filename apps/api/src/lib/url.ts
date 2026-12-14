import { createHash } from "node:crypto";

/**
 * Parámetros que solo sirven para medir clics o campañas: no cambian de producto.
 * (No se incluyen `variant`, `color`, `size`, etc.: esos SÍ identifican otra variante.)
 */
const TRACKING_PARAMS =
  /^(utm_|fbclid$|gclid$|gbraid$|wbraid$|msclkid$|dclid$|yclid$|mc_cid$|mc_eid$|igshid$|ref$|ref_$|referrer$|spm$|scm$|_encoding$|pd_rd_|pf_rd_|linkcode$)/i;

const AMAZON_HOST = /(^|\.)amazon\.[a-z.]+$/i;
const AMAZON_ASIN = /\/(?:dp|gp\/product|gp\/aw\/d|product)\/([A-Z0-9]{10})(?=[/?#]|$)/i;
const MERCADOLIBRE_HOST = /(^|\.)(mercadolibre|mercadolivre)\.[a-z.]+$/i;
const ALIEXPRESS_HOST = /(^|\.)aliexpress\.(com|us)$/i;
const ALIEXPRESS_ITEM = /\/item\/(\d+)\.html/i;

/**
 * Normaliza una URL para deduplicar productos: el mismo producto compartido desde distintos
 * lugares (con parámetros de seguimiento, otro idioma, otro orden) debe dar la MISMA URL.
 *
 *  - Amazon: se reduce a `https://<host>/dp/<ASIN>` (el resto del enlace es ruido y recomendaciones).
 *  - Mercado Libre: se descarta todo el query (es solo seguimiento y posición en el listado).
 *  - AliExpress: `https://www.aliexpress.com/item/<id>.html`.
 *  - Resto: sin hash, sin credenciales, sin parámetros de seguimiento, ordenada y sin "/" final.
 */
export function normalizeUrl(raw: string): string {
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Protocolo no soportado");
  }
  url.hash = "";
  url.username = "";
  url.password = "";

  if (AMAZON_HOST.test(url.hostname)) {
    const asin = AMAZON_ASIN.exec(url.pathname)?.[1];
    if (asin) return `https://${url.hostname}/dp/${asin.toUpperCase()}`;
  }

  if (ALIEXPRESS_HOST.test(url.hostname)) {
    const id = ALIEXPRESS_ITEM.exec(url.pathname)?.[1];
    if (id) return `https://www.aliexpress.com/item/${id}.html`;
  }

  if (MERCADOLIBRE_HOST.test(url.hostname)) url.search = "";

  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    url.pathname = url.pathname.slice(0, -1);
  }
  return url.toString();
}

export const hashUrl = (normalized: string) =>
  createHash("sha256").update(normalized).digest("hex");
