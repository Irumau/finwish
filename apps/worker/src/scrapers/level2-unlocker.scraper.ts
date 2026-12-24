import { FetchError, assertPublicUrl } from "../lib/safe-fetch";
import { withTimeLimit } from "../lib/time-limit";
import { looksBlocked } from "./blocked-page";
import type { ScrapeData } from "./level1-http.scraper";
import type { Level2Scraper } from "./level2";
import { parseProductPage } from "./site-extractors";

type Options = {
  apiKey: string;
  zone: string; // zona de tipo "Web Unlocker API" (distinta de la zona SERP de las búsquedas)
  endpoint?: string;
  fetchFn?: typeof fetch; // inyectable para pruebas
};

/**
 * Respaldo de pago: Web Unlocker API de Bright Data. Entrega el HTML ya desbloqueado
 * (CAPTCHA, huellas, IPs rotativas). Cada pedido exitoso gasta 1 crédito del cupo compartido.
 */
export class BrightDataUnlockerScraper implements Level2Scraper {
  readonly id = "brightdata-unlocker";
  readonly paid = true;
  readonly timeoutMs = 60_000;
  private readonly endpoint: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: Options) {
    if (!options.apiKey || !options.zone) throw new Error("Unlocker: faltan apiKey y zone");
    this.endpoint = options.endpoint ?? "https://api.brightdata.com/request";
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async fetchRaw(url: string, signal: AbortSignal): Promise<{ html: string; finalUrl: string; status: number }> {
    await assertPublicUrl(url, false); // no se le pasa al servicio un destino interno
    const response = await this.fetchFn(this.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.options.apiKey}` },
      body: JSON.stringify({ zone: this.options.zone, url, format: "raw" }),
      signal,
    });
    // El mensaje de error NUNCA incluye la clave ni los encabezados.
    if (!response.ok) throw new Error(`Bright Data Unlocker respondió HTTP ${response.status}`);
    return { html: await response.text(), finalUrl: url, status: response.status };
  }

  async scrape(url: string, signal: AbortSignal): Promise<ScrapeData> {
    const { html } = await this.fetchRaw(url, signal);
    if (looksBlocked(html)) {
      // El servicio respondió: ese pedido ya cuenta como gastado
      throw Object.assign(new FetchError("El desbloqueo devolvió una página de bloqueo", "http", 403), { billed: true });
    }
    return withTimeLimit(() => parseProductPage(html, url));
  }
}
