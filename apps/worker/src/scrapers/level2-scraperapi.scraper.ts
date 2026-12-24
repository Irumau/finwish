import { FetchError, assertPublicUrl } from "../lib/safe-fetch";
import { withTimeLimit } from "../lib/time-limit";
import { looksBlocked } from "./blocked-page";
import type { ScrapeData } from "./level1-http.scraper";
import type { Level2Scraper } from "./level2";
import { parseProductPage } from "./site-extractors";

type Options = {
  apiKey: string;
  endpoint?: string;
  fetchFn?: typeof fetch; // inyectable para pruebas
  /** Ejecuta el JavaScript de la página (10 créditos en vez de 1; necesario para tiendas que dibujan el precio con JS). */
  render?: boolean;
  /** Proxies premium (10 créditos; 25 junto con render). Para tiendas con protección fuerte. */
  premium?: boolean;
};

/**
 * Respaldo de pago: ScraperAPI (proxy que entrega el HTML ya desbloqueado). Plan gratis: 1.000 créditos
 * al mes; un pedido a Amazon cuesta 5. Se usa SOLO con las tiendas que se le asignan en level2-slots.
 *
 * La clave viaja en la URL del pedido (así lo exige el servicio), por eso NINGÚN mensaje de error
 * incluye la URL del pedido ni el error original de `fetch`.
 */
export class ScraperApiScraper implements Level2Scraper {
  readonly id = "scraperapi";
  readonly paid = true;
  readonly timeoutMs = 70_000; // el propio servicio recomienda esperar hasta 70 s
  private readonly endpoint: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: Options) {
    if (!options.apiKey) throw new Error("ScraperAPI: falta la clave");
    this.endpoint = options.endpoint ?? "https://api.scraperapi.com/";
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async fetchRaw(url: string, signal: AbortSignal): Promise<{ html: string; status: number }> {
    await assertPublicUrl(url, false); // no se le pasa al servicio un destino interno
    const request = new URL(this.endpoint);
    request.searchParams.set("api_key", this.options.apiKey);
    request.searchParams.set("url", url);
    if (this.options.render) request.searchParams.set("render", "true");
    if (this.options.premium) request.searchParams.set("premium", "true");

    let response: Response;
    try {
      response = await this.fetchFn(request, { signal });
    } catch (error) {
      if (signal.aborted) throw error; // el orquestador informa el tiempo agotado
      throw new Error("ScraperAPI: error de red"); // el error original de fetch puede traer la URL con la clave
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error(`ScraperAPI rechazó la clave o no quedan créditos (HTTP ${response.status})`);
    }
    if (!response.ok) throw new Error(`ScraperAPI respondió HTTP ${response.status}`);
    return { html: await response.text(), status: response.status };
  }

  async scrape(url: string, signal: AbortSignal): Promise<ScrapeData> {
    const { html } = await this.fetchRaw(url, signal);
    if (looksBlocked(html)) {
      // El servicio respondió con éxito: ese pedido ya se cobró
      throw Object.assign(new FetchError("ScraperAPI devolvió una página de bloqueo", "http", 403), { billed: true });
    }
    return withTimeLimit(() => parseProductPage(html, url));
  }
}
