import * as cheerio from "cheerio";
import { parsePriceText } from "../providers/price-text";
import { parseProductHtml, type ScrapeData } from "./level1-http.scraper";

type CheerioRoot = ReturnType<typeof cheerio.load>;
type Extracted = Pick<ScrapeData, "title" | "imageUrl" | "storeName" | "price" | "currency"> & {
  /** Campos en los que la tienda tiene PRIORIDAD sobre el parser genérico (porque sus metadatos mienten). */
  force?: ("title" | "storeName" | "currency")[];
};

const clean = (value: string | undefined, max: number) => {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : undefined;
};

// ---------- Amazon ----------
// Amazon no publica el producto en JSON-LD: el precio vive en su propio HTML. Estos selectores
// son los de las páginas de producto conocidas, y Amazon los cambia de vez en cuando: si dejan
// de funcionar, `pnpm --filter @finwish/worker scrape:debug <url> --save` permite ver la página real.

const AMAZON_CURRENCY_BY_DOMAIN: Record<string, string> = {
  "amazon.com": "USD",
  "amazon.com.mx": "MXN",
  "amazon.com.br": "BRL",
  "amazon.es": "EUR",
  "amazon.de": "EUR",
  "amazon.fr": "EUR",
  "amazon.it": "EUR",
  "amazon.nl": "EUR",
  "amazon.co.uk": "GBP",
  "amazon.ca": "CAD",
};

/** El precio ACTUAL, no el tachado de lista (que va dentro de `.a-text-price`). */
const AMAZON_PRICE_SELECTORS = [
  "#corePrice_feature_div .a-price:not(.a-text-price) .a-offscreen",
  "#corePriceDisplay_desktop_feature_div .a-price:not(.a-text-price) .a-offscreen",
  "#apex_desktop .a-price:not(.a-text-price) .a-offscreen",
  "#priceblock_dealprice",
  "#priceblock_ourprice",
  ".a-price:not(.a-text-price) .a-offscreen",
];

export function extractAmazon($: CheerioRoot, pageUrl: string): Extracted {
  const host = new URL(pageUrl).hostname.replace(/^www\./, "");
  const fallbackCurrency = AMAZON_CURRENCY_BY_DOMAIN[host];

  let price: number | undefined;
  let currency: string | undefined;
  if (fallbackCurrency) {
    for (const selector of AMAZON_PRICE_SELECTORS) {
      const parsed = parsePriceText($(selector).first().text(), fallbackCurrency);
      if (parsed) {
        ({ price, currency } = parsed);
        break;
      }
    }
  }

  const title = clean($("#productTitle").first().text(), 500) ?? clean($('meta[name="title"]').attr("content"), 500);
  const image = $("#landingImage").attr("data-old-hires") || $("#landingImage").attr("src") || undefined;
  const imageUrl = image && /^https?:\/\//.test(image) ? image : undefined;

  // El <title> de la pestaña ("Amazon.com: ... : Juguetes y Juegos") trae ruido: el del producto es #productTitle.
  return { title, imageUrl, storeName: "Amazon", price, currency, force: title ? ["title", "storeName"] : ["storeName"] };
}

// ---------- Shein ----------
// Shein publica precio y moneda en el JSON-LD solo por talle (variantes) y, en los metadatos
// OpenGraph, el monto en moneda local pero con `product:price:currency` = USD (comprobado con una
// página real: monto 25624 = "ARS$25.624" en pantalla). Tomar esa moneda guardaría pesos como dólares,
// así que la moneda se toma de la configuración del sitio (`bsLibsEnvs.currency`), que sí es la real.

const SHEIN_SITE_CURRENCY = /"bsLibsEnvs"\s*:\s*\{[^{}]*?"currency"\s*:\s*"([A-Z]{3})"/;

export function extractShein(html: string): Extracted {
  const currency = SHEIN_SITE_CURRENCY.exec(html)?.[1];
  return { storeName: "SHEIN", currency, force: currency ? ["currency"] : [] };
}

// ---------- AliExpress ----------
// El sitio declara `og:site_name` = "aliexpress." (con el punto); el resto de los datos (JSON-LD) está bien.
export const extractAliExpress = (): Extracted => ({ storeName: "AliExpress", force: ["storeName"] });

// ---------- Aplicación ----------

/** Completa SOLO lo que falta de `data` con el extractor de la tienda (no pisa lo que ya se obtuvo). */
export function applySiteExtractors(data: ScrapeData, html: string, pageUrl: string): ScrapeData {
  let host: string;
  try {
    host = new URL(pageUrl).hostname;
  } catch {
    return data;
  }

  let found: Extracted | null = null;
  if (/(^|\.)amazon\.[a-z.]+$/i.test(host)) found = extractAmazon(cheerio.load(html), pageUrl);
  else if (/(^|\.)shein\.[a-z.]+$/i.test(host)) found = extractShein(html);
  else if (/(^|\.)aliexpress\.[a-z.]+$/i.test(host)) found = extractAliExpress();
  // Temu: pendiente (hoy muestra un captcha de seguridad, no hay página real para escribir el extractor).
  if (!found) return data;
  const force = new Set(found.force ?? []);
  // La moneda de Shein solo se impone si el precio NO vino del JSON-LD (ahí la moneda ya es la correcta).
  const forceCurrency = force.has("currency") && data.source !== "json-ld";
  // Igual con el título: si el producto vino de JSON-LD (datos estructurados) ese título ya es el bueno.
  const forceTitle = force.has("title") && data.source !== "json-ld";

  const merged: ScrapeData = {
    ...data,
    title: forceTitle ? (found.title ?? data.title) : (data.title ?? found.title),
    imageUrl: data.imageUrl ?? found.imageUrl,
    storeName: force.has("storeName") ? (found.storeName ?? data.storeName) : (data.storeName ?? found.storeName),
    price: data.price ?? found.price,
    currency: forceCurrency ? (found.currency ?? data.currency) : (data.currency ?? found.currency),
  };
  const filledFromSite =
    (data.price === undefined && found.price !== undefined) || (data.title === undefined && found.title !== undefined);
  if (filledFromSite && merged.source === "none") merged.source = "site";
  return merged;
}

/** Parser completo de una página ya descargada: genérico (JSON-LD / OpenGraph) + reglas por tienda. */
export function parseProductPage(html: string, pageUrl: string): ScrapeData {
  const data = applySiteExtractors(parseProductHtml(html, pageUrl), html, pageUrl);
  // Sin precio y con título de pantalla de acceso/verificación ("Temu | Iniciar sesión"):
  // ese título no es del producto y quedaría en el producto global. Se descarta.
  if (data.price === undefined && data.title !== undefined && isGenericPageTitle(data.title)) {
    return { ...data, title: undefined };
  }
  return data;
}

/** Títulos típicos de páginas de login, captcha o bloqueo (no de un producto). */
const GENERIC_TITLE =
  /(^|\|\s|-\s)(iniciar sesi[oó]n|inicia sesi[oó]n|ingresar|acceder|sign in|log ?in|just a moment|un momento|robot check|attention required|access denied|acceso denegado|verificaci[oó]n de seguridad|security check|captcha)(?![\p{L}\d])/iu;

export function isGenericPageTitle(title: string): boolean {
  return GENERIC_TITLE.test(title.trim());
}
