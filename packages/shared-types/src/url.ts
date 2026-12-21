// Lógica pura (sin dependencias de Node) para que la usen la API, el worker y el frontend.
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
const SHEIN_HOST = /(^|\.)shein\.[a-z.]+$/i;
const SHEIN_PRODUCT = /^(.*-p-\d+)(?:-cat-\d+)?\.html$/i; // el número tras "-p-" es el ID del producto
const TEMU_HOST = /(^|\.)temu\.com$/i;
const TEMU_PATH_ID = /-g-(\d+)\.html$/i;
const TEMU_REGION = /^\/([a-z]{2})(?:\/|$)/i;

const GOOGLE_HOST = /(^|\.)google\.[a-z.]+$/i;
/** Parámetros de una ficha de Google Shopping que solo describen desde dónde se llegó. */
const GOOGLE_SHOPPING_NOISE = ["pvorigin", "shem", "shndl", "source", "pvt"];

function parseGoogleShopping(raw: string): URL | null {
  try {
    const url = new URL(raw);
    const isShoppingCard = GOOGLE_HOST.test(url.hostname) && url.pathname === "/search" && url.searchParams.get("ibp") === "oshop";
    return isShoppingCard ? url : null;
  } catch {
    return null;
  }
}

/** ¿Es la ficha de un producto en Google Shopping (lo que entrega Bright Data como enlace de una oferta)? */
export const isGoogleShoppingUrl = (raw: string): boolean => parseGoogleShopping(raw) !== null;

/**
 * Identidad de un producto de Google Shopping: su `catalogid` (o, si falta, `productid`), que viene dentro de
 * `prds`. El texto de la búsqueda (`q`) NO sirve: el mismo producto encontrado con otra búsqueda es el mismo.
 * Devuelve null si no es una ficha de Google Shopping o no trae ninguno de los dos identificadores.
 */
export function googleShoppingKey(raw: string): string | null {
  const url = parseGoogleShopping(raw);
  const prds = url?.searchParams.get("prds");
  if (!prds) return null;
  const fields = new Map(prds.split(",").map((part) => part.split(":", 2) as [string, string | undefined]));
  for (const name of ["catalogid", "productid"] as const) {
    const value = fields.get(name);
    if (value && /^\d{5,25}$/.test(value)) return `google-shopping:${name}:${value}`;
  }
  return null;
}

/**
 * Lo que se hashea para saber si dos enlaces son el MISMO producto: la identidad de Google Shopping si la hay,
 * y si no, la URL normalizada (igual que siempre, así los hashes ya guardados no cambian).
 */
export function productIdentity(raw: string): string {
  return googleShoppingKey(raw) ?? normalizeProductUrl(raw);
}

/**
 * Normaliza una URL para deduplicar productos: el mismo producto compartido desde distintos
 * lugares (con parámetros de seguimiento, otro idioma, otro orden) debe dar la MISMA URL.
 *
 *  - Amazon: se reduce a `https://<host>/dp/<ASIN>` (el resto del enlace es ruido y recomendaciones).
 *  - Mercado Libre: se descarta todo el query (es solo seguimiento y posición en el listado).
 *  - AliExpress: `https://www.aliexpress.com/item/<id>.html`.
 *  - Shein: `https://<host>/<slug>-p-<id>.html` (el query y el "-cat-" son seguimiento; cada color es otro ID).
 *  - Temu: `https://www.temu.com/<país>/goods.html?goods_id=<id>` (los enlaces compartidos arrastran decenas de parámetros).
 *  - Resto: sin hash, sin credenciales, sin parámetros de seguimiento, ordenada y sin "/" final.
 */
export function normalizeProductUrl(raw: string): string {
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

  if (SHEIN_HOST.test(url.hostname)) {
    const match = SHEIN_PRODUCT.exec(url.pathname);
    if (match) return `https://${url.hostname}${match[1]}.html`;
  }

  if (TEMU_HOST.test(url.hostname)) {
    const id = url.searchParams.get("goods_id") ?? TEMU_PATH_ID.exec(url.pathname)?.[1];
    if (id && /^\d+$/.test(id)) {
      const region = TEMU_REGION.exec(url.pathname)?.[1]?.toLowerCase();
      return `https://www.temu.com/${region ? `${region}/` : ""}goods.html?goods_id=${id}`;
    }
  }

  if (parseGoogleShopping(url.toString())) {
    for (const key of GOOGLE_SHOPPING_NOISE) url.searchParams.delete(key);
    url.searchParams.sort();
    return url.toString();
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
