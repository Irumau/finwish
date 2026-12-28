import { FetchError, fetchHtml, type FetchHtmlOptions } from "../lib/safe-fetch";
import { withTimeLimit } from "../lib/time-limit";
import { amazonCurrencyCookie } from "./amazon-currency";
import { isChallengeUrl, looksBlocked } from "./blocked-page";
import type { ScrapeData } from "./level1-http.scraper";
import { parseProductPage } from "./site-extractors";

const blocked = () => new FetchError("La tienda pidió una verificación anti-bot", "http", 403);

/** Lee una página ya descargada con las reglas de cada tienda. Si es una pantalla de verificación, lo dice. */
export function readLevel1(html: string, finalUrl: string): ScrapeData {
  // Redirigido a una verificación anti-bot (Shein, Amazon...): se trata como bloqueo para que escale al nivel 2.
  if (isChallengeUrl(finalUrl)) throw blocked();
  const data = withTimeLimit(() => parseProductPage(html, finalUrl));
  // Solo sin precio: una página común también puede traer el código de Cloudflare que delata a una de bloqueo
  if (data.price === undefined && looksBlocked(html, 200)) throw blocked();
  return data;
}

/** Descarga la página pidiendo los precios en la moneda propia de la tienda. */
export const fetchStorePage = (url: string, options: FetchHtmlOptions) => fetchHtml(url, { ...options, cookieFor: amazonCurrencyCookie });

/** Nivel 1: pedido HTTP simple, gratis y rápido. */
export async function scrapeLevel1(url: string, options: FetchHtmlOptions): Promise<ScrapeData> {
  const { html, finalUrl } = await fetchStorePage(url, options);
  return readLevel1(html, finalUrl);
}
