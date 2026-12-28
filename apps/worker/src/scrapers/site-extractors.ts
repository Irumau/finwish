import { amazonCurrency } from "./amazon-currency";
import * as cheerio from "cheerio";
import { parsePriceText } from "../providers/price-text";
import { isGenericPageTitle, parseProductHtml, type ScrapeData } from "./level1-http.scraper";

export { isGenericPageTitle };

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

/** El precio ACTUAL, no el tachado de lista (que va dentro de `.a-text-price`). */
const AMAZON_PRICE_SELECTORS = [
  "#corePrice_feature_div .a-price:not(.a-text-price)",
  "#corePriceDisplay_desktop_feature_div .a-price:not(.a-text-price)",
  "#apex_desktop .a-price:not(.a-text-price)",
  "#priceblock_dealprice",
  "#priceblock_ourprice",
  // Solo las columnas del producto: en toda la página hay precios de otros productos (sugeridos, patrocinados)
  "#rightCol .a-price:not(.a-text-price)",
  "#centerCol .a-price:not(.a-text-price)",
];

/** Lo que dice un precio de Amazon. A veces el texto para lectores de pantalla viene vacío y el número está solo en la parte visible. */
function amazonPriceText($: CheerioRoot, selector: string): string {
  const element = $(selector).first();
  const hidden = element.find(".a-offscreen").first().text().trim();
  // `.text()` del elemento entero sirve para los selectores viejos, que apuntan directo al número
  return hidden || element.find('[aria-hidden="true"]').first().text().trim() || element.text().trim();
}

/**
 * Por qué una página de Amazon no trae precio, con sus propias palabras. Solo para el diagnóstico: puede estar en
 * otra moneda, agotado o sin envío al país desde el que se mira.
 */
export function explainAmazon(html: string): Record<string, string | number> {
  const $ = cheerio.load(html);
  $("script, style").remove();
  const text = (selector: string) => clean($(selector).first().text(), 160) ?? "(no está)";
  return {
    "se envía a": text("#glow-ingress-line2"),
    disponibilidad: text("#availability"),
    entrega: text("#deliveryBlockMessage"),
    agotado: text("#outOfStock"),
    "otras opciones de compra": text("#buybox-see-all-buying-choices"),
    "precios en las columnas del producto": $("#rightCol .a-price, #centerCol .a-price").length,
    "precio que se ve": amazonPriceText($, AMAZON_PRICE_SELECTORS.join(", ")) || "(no está)",
    "precio en el formulario": `${$("#twister-plus-price-data-price-unit").attr("value") ?? ""} ${$("#twister-plus-price-data-price").attr("value") ?? "(no está)"}`.trim(),
  };
}

/** Un precio en otra moneda que la de la tienda no se toma: el mismo producto pasaría de dólares a pesos según quién lo lea. */
export function extractAmazon($: CheerioRoot, pageUrl: string): Extracted {
  const storeCurrency = amazonCurrency(new URL(pageUrl).hostname);

  let price: number | undefined;
  let currency: string | undefined;
  if (storeCurrency) {
    for (const selector of AMAZON_PRICE_SELECTORS) {
      const parsed = parsePriceText(amazonPriceText($, selector), storeCurrency);
      if (parsed?.currency === storeCurrency) {
        ({ price, currency } = parsed);
        break;
      }
    }
    if (price === undefined) {
      // Último recurso: el dato oculto con el que Amazon arma la compra de la opción elegida
      const unit = $("#twister-plus-price-data-price-unit").attr("value") ?? "";
      const parsed = parsePriceText(`${unit}${$("#twister-plus-price-data-price").attr("value") ?? ""}`, storeCurrency);
      if (parsed?.currency === storeCurrency) ({ price, currency } = parsed);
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

