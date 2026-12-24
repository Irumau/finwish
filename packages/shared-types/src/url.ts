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
const MERCADOLIBRE_CATALOG = /\/p\/(ML[A-Z]\d+)\/?$/i;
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
 *  - Mercado Libre: se descarta todo el query (es solo seguimiento y posición en el listado); la ficha de catálogo
 *    queda en `https://<host>/p/<id>`.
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

  if (MERCADOLIBRE_HOST.test(url.hostname)) {
    // La ficha de catálogo es la misma con o sin el nombre delante (los enlaces de la app vienen sin él)
    const id = MERCADOLIBRE_CATALOG.exec(url.pathname)?.[1];
    if (id) return `https://${url.hostname}/p/${id.toUpperCase()}`;
    url.search = "";
  }

  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    url.pathname = url.pathname.slice(0, -1);
  }
  return url.toString();
}

// ---------- Enlaces cortos ----------

/** Terminación completa (.com, .es, .com.ar, .co.uk): "mercadolibre.com.otro.com" no es Mercado Libre. */
const STORE_DOMAIN = /^(?:[a-z0-9-]+\.)*(?:mercadoli[bv]re|amazon)\.(?:com|com\.[a-z]{2}|co\.[a-z]{2}|[a-z]{2})$/i;
const SHORT_HOSTS = new Set(["meli.la", "a.co", "amzn.to", "amzn.eu"]);
const MERCADOLIBRE_PRODUCT = /\/(?:p|up)\/ML[A-Z]U?\d+|\/ML[A-Z]-\d+/i;

const parseHttps = (raw: string, base?: string): URL | null => {
  try {
    const url = new URL(raw, base);
    return url.protocol === "https:" && url.port === "" && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
};

/** ¿Es un enlace de los que arma el botón "Compartir" de la app de Mercado Libre o de Amazon? No dice cuál es el producto. */
export function isShortLink(raw: string): boolean {
  const url = parseHttps(raw.replace(/^http:/i, "https:"));
  if (!url) return false;
  return SHORT_HOSTS.has(url.hostname) || (STORE_DOMAIN.test(url.hostname) && MERCADOLIBRE_HOST.test(url.hostname) && url.pathname.startsWith("/sec/"));
}

function productAddress(url: URL): string | null {
  if (!STORE_DOMAIN.test(url.hostname)) return null;
  const known = MERCADOLIBRE_HOST.test(url.hostname) ? MERCADOLIBRE_PRODUCT.test(url.pathname) : AMAZON_ASIN.test(url.pathname);
  if (known) return normalizeProductUrl(url.toString());
  // Mercado Libre puede mandar primero a su verificación, con el producto como destino: alcanza con leer la dirección
  const next = url.pathname === "/gz/account-verification" ? parseHttps(url.searchParams.get("go") ?? "") : null;
  return next && next.pathname !== url.pathname ? productAddress(next) : null;
}

/**
 * Dirección real del producto detrás de un enlace corto, o null si no se pudo averiguar. Solo mira a dónde redirige: no
 * abre la página del producto. Nunca sale de las tiendas conocidas, así que sirve aunque el enlace lo escriba cualquiera.
 */
export async function resolveShortLink(raw: string, request: typeof fetch = fetch, timeoutMs = 5_000): Promise<string | null> {
  if (!isShortLink(raw)) return null;
  const signal = AbortSignal.timeout(timeoutMs);
  let current = parseHttps(raw.replace(/^http:/i, "https:"));
  try {
    for (let hop = 0; current && hop < 4; hop++) {
      const response = await request(current.toString(), {
        redirect: "manual",
        signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
          Accept: "text/html",
          "Accept-Language": "es-AR,es;q=0.9",
        },
      });
      await response.body?.cancel();
      const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
      const next = location ? parseHttps(location, current.toString()) : null;
      if (!next) return null;
      const product = productAddress(next);
      if (product) return product;
      if (!isShortLink(next.toString()) && !STORE_DOMAIN.test(next.hostname)) return null;
      current = next;
    }
  } catch {
    /* sin conexión o sin respuesta a tiempo: se sigue con el enlace como vino */
  }
  return null;
}
