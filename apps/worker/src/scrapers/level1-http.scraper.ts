import * as cheerio from "cheerio";
import { FetchError, fetchHtml, type FetchHtmlOptions } from "../lib/safe-fetch";
import { withTimeLimit } from "../lib/time-limit";
import { isChallengeUrl } from "./blocked-page";
import { extractIdentifiers } from "./identifiers";

/**
 * Nivel 1 del pipeline (TRD 2.2): descarga HTTP + Cheerio.
 * Prioridad de lectura: JSON-LD (@type Product) -> OpenGraph/microdatos -> <title>.
 */
export type ScrapeData = {
  title?: string;
  imageUrl?: string;
  storeName?: string;
  price?: number;
  currency?: string;
  /** Código de barras (EAN/UPC), si la página lo publica. */
  gtin?: string;
  /** Modelo del fabricante, si la página lo publica. */
  model?: string;
  source: "json-ld" | "opengraph" | "site" | "none";
};

// ---------- utilidades ----------

const clean = (value: unknown, max: number): string | undefined => {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : undefined;
};

/** "1299.99", "1.299,99", "1,299.99", "$ 1299", 1299.99 -> número con 2 decimales; si no, undefined. */
export function parsePrice(value: unknown): number | undefined {
  let n: number;
  if (typeof value === "number") {
    n = value;
  } else if (typeof value === "string") {
    let s = value.replace(/[^\d.,]/g, "");
    if (!s) return undefined;
    const lastDot = s.lastIndexOf(".");
    const lastComma = s.lastIndexOf(",");
    if (lastDot !== -1 && lastComma !== -1) {
      // Hay de los dos: el que aparece último es el decimal y el otro es de miles
      const decimalSep = lastDot > lastComma ? "." : ",";
      const thousandsSep = decimalSep === "." ? "," : ".";
      s = s.split(thousandsSep).join("").replace(decimalSep, ".");
    } else if (lastComma !== -1) {
      // Solo comas: "1,299,000" son miles; "12,99" es decimal
      s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
    } else if (lastDot !== -1 && s.indexOf(".") !== lastDot) {
      s = s.replace(/\./g, ""); // varios puntos: son miles
    }
    n = Number(s);
  } else {
    return undefined;
  }
  if (!Number.isFinite(n) || n <= 0 || n > 9_999_999_999.99) return undefined;
  return Math.round(n * 100) / 100;
}

const normalizeCurrency = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : undefined;
};

/** Último recurso cuando la página no declara moneda: se deduce del dominio (solo países conocidos). */
function currencyFromHost(hostname: string): string | undefined {
  const host = hostname.toLowerCase();
  if (host.endsWith(".ar")) return "ARS";
  if (host.endsWith(".co")) return "COP";
  if (host.endsWith(".cl")) return "CLP";
  if (host.endsWith(".es")) return "EUR";
  return undefined;
}

function resolveHttpUrl(value: unknown, base: string): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const url = new URL(value.trim(), base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    const text = url.toString();
    return text.length <= 2048 ? text : undefined;
  } catch {
    return undefined;
  }
}

// ---------- JSON-LD ----------

type JsonObject = Record<string, unknown>;

function collectNodes(value: unknown, out: JsonObject[]) {
  if (Array.isArray(value)) {
    for (const item of value) collectNodes(item, out);
    return;
  }
  if (value && typeof value === "object") {
    const node = value as JsonObject;
    out.push(node);
    if (node["@graph"]) collectNodes(node["@graph"], out);
  }
}

function isProductNode(node: JsonObject): boolean {
  const type = node["@type"];
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => typeof t === "string" && /(^|\/)Product$/.test(t));
}

function firstImage(value: unknown): unknown {
  if (Array.isArray(value)) return firstImage(value[0]);
  if (value && typeof value === "object") return (value as JsonObject).url;
  return value;
}

type OfferCandidate = { price: number; currency?: string };

/**
 * `inheritedCurrency`: en un AggregateOffer la moneda suele declararse en la oferta padre
 * y las ofertas hijas solo traen `price`; por eso se baja la moneda del padre a los hijos.
 */
function offerCandidates(offers: unknown, inheritedCurrency?: string): OfferCandidate[] {
  const list = Array.isArray(offers) ? offers : offers ? [offers] : [];
  const out: OfferCandidate[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const offer = raw as JsonObject;
    const spec = Array.isArray(offer.priceSpecification)
      ? offer.priceSpecification[0]
      : offer.priceSpecification;
    const specObj = spec && typeof spec === "object" ? (spec as JsonObject) : {};
    const currency =
      normalizeCurrency(offer.priceCurrency) ??
      normalizeCurrency(specObj.priceCurrency) ??
      inheritedCurrency;

    out.push(...offerCandidates(offer.offers, currency)); // AggregateOffer anida ofertas
    const price =
      parsePrice(offer.price) ?? parsePrice(offer.lowPrice) ?? parsePrice(specObj.price);
    if (price !== undefined) out.push({ price, currency });
  }
  return out;
}

// ---------- parser (función pura: HTML -> datos) ----------

export function parseProductHtml(html: string, pageUrl: string): ScrapeData {
  const $ = cheerio.load(html);

  // 1. JSON-LD
  const nodes: JsonObject[] = [];
  $('script[type="application/ld+json"]').each((_, element) => {
    const raw = $(element).html();
    if (!raw) return;
    try {
      collectNodes(JSON.parse(raw), nodes);
    } catch {
      /* bloque mal formado: se ignora */
    }
  });
  const product = nodes.find(isProductNode);

  let title = clean(product?.name, 500);
  let imageUrl = resolveHttpUrl(firstImage(product?.image), pageUrl);
  let price: number | undefined;
  let currency: string | undefined;
  let source: ScrapeData["source"] = "none";

  if (product) {
    const candidates = offerCandidates(product.offers);
    // Con varias ofertas (variantes) nos quedamos con la más barata
    const cheapest = candidates.sort((a, b) => a.price - b.price)[0];
    if (cheapest) {
      price = cheapest.price;
      currency = cheapest.currency ?? candidates.find((c) => c.currency)?.currency;
      source = "json-ld";
    }
  }

  // 2. OpenGraph / microdatos, solo para lo que falte
  const meta = (selector: string) => clean($(selector).first().attr("content"), 2048);

  title ??=
    clean(meta('meta[property="og:title"]'), 500) ??
    clean(meta('meta[name="twitter:title"]'), 500) ??
    clean($("title").first().text(), 500);

  imageUrl ??=
    resolveHttpUrl(meta('meta[property="og:image"]'), pageUrl) ??
    resolveHttpUrl(meta('meta[property="og:image:secure_url"]'), pageUrl) ??
    resolveHttpUrl(meta('meta[name="twitter:image"]'), pageUrl);

  if (price === undefined) {
    price =
      parsePrice(meta('meta[property="product:price:amount"]')) ??
      parsePrice(meta('meta[property="og:price:amount"]')) ??
      parsePrice(meta('meta[itemprop="price"]')) ??
      parsePrice($('[itemprop="price"]').first().attr("content"));
    if (price !== undefined) source = "opengraph";
  }
  if (currency === undefined) {
    currency =
      normalizeCurrency(meta('meta[property="product:price:currency"]')) ??
      normalizeCurrency(meta('meta[property="og:price:currency"]')) ??
      normalizeCurrency(meta('meta[itemprop="priceCurrency"]')) ??
      normalizeCurrency($('[itemprop="priceCurrency"]').first().attr("content"));
  }

  let hostname = "";
  try {
    hostname = new URL(pageUrl).hostname;
  } catch {
    /* sin host */
  }
  if (price !== undefined && currency === undefined) currency = currencyFromHost(hostname);

  // Algunos sitios declaran el nombre con un punto sobrante ("aliexpress."): se limpia, y si queda vacío se usa el dominio.
  const siteName = clean(meta('meta[property="og:site_name"]')?.replace(/[.\s]+$/, ""), 100);
  const storeName = siteName && siteName.length >= 2 ? siteName : clean(hostname.replace(/^www\./, ""), 100);

  // Sin precio, un título de login/captcha ("Temu | Iniciar sesión") o que es solo el nombre de la
  // tienda ("Mercado Libre" en su pantalla de verificación) no describe el producto: se descarta
  // para que no quede guardado en el producto global ni tape un dato mejor del nivel 2.
  if (price === undefined && title !== undefined && isJunkTitle(title, hostname)) title = undefined;

  return { title, imageUrl, storeName, price, currency, ...extractIdentifiers($, product), source };
}

/** Títulos típicos de páginas de login, captcha o bloqueo (no de un producto). */
const GENERIC_TITLE =
  /(^|\|\s|-\s)(iniciar sesi[oó]n|inicia sesi[oó]n|ingresar|acceder|sign in|log ?in|just a moment|un momento|robot check|attention required|access denied|acceso denegado|verificaci[oó]n de seguridad|security check|captcha)(?![\p{L}\d])/iu;

export function isGenericPageTitle(title: string): boolean {
  return GENERIC_TITLE.test(title.trim());
}

const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\d]/gu, "");

/** ¿El título es solo el nombre de la tienda? ("Mercado Libre", "Temu", "Amazon.com") */
function isBrandOnlyTitle(title: string, hostname: string): boolean {
  const host = hostname.replace(/^www\./, "");
  const brand = squash(host.split(".")[0] ?? "");
  const normalized = squash(title);
  return normalized.length >= 3 && (normalized === brand || normalized === squash(host));
}

function isJunkTitle(title: string, hostname: string): boolean {
  return isGenericPageTitle(title) || isBrandOnlyTitle(title, hostname);
}

/** Éxito del nivel 1 = título, precio y moneda (TRD: sin ellos se escala al nivel 2). */
export const isComplete = (data: ScrapeData) =>
  data.title !== undefined && data.price !== undefined && data.currency !== undefined;

export async function scrapeLevel1(url: string, options: FetchHtmlOptions): Promise<ScrapeData> {
  const { html, finalUrl } = await fetchHtml(url, options);
  // Redirigido a una verificación anti-bot (Shein, Amazon...): se trata como bloqueo para que escale al nivel 2.
  if (isChallengeUrl(finalUrl)) throw new FetchError("La tienda pidió una verificación anti-bot", "http", 403);
  return withTimeLimit(() => parseProductHtml(html, finalUrl));
}
