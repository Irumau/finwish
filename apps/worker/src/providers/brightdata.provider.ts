import { acceptImage } from "./image";
import { parsePriceText } from "./price-text";
import type { RawOffer, SearchProvider, SearchQuery } from "./types";

/** Mercados soportados: parámetros de Google (gl/hl) y moneda local para el "$" ambiguo. */
const MARKETS: Record<string, { gl: string; hl: string; currency: string }> = {
  AR: { gl: "ar", hl: "es", currency: "ARS" },
  CO: { gl: "co", hl: "es", currency: "COP" },
  CL: { gl: "cl", hl: "es", currency: "CLP" },
  MX: { gl: "mx", hl: "es", currency: "MXN" },
  UY: { gl: "uy", hl: "es", currency: "UYU" },
  PE: { gl: "pe", hl: "es", currency: "PEN" },
  BR: { gl: "br", hl: "pt", currency: "BRL" },
  US: { gl: "us", hl: "en", currency: "USD" },
  ES: { gl: "es", hl: "es", currency: "EUR" },
};

type Options = {
  apiKey: string;
  zone: string; // nombre de tu zona "SERP API" en el panel de Bright Data
  endpoint?: string;
  fetchFn?: typeof fetch; // inyectable para pruebas
};

/**
 * Google Shopping a través de la SERP API de Bright Data (POST /request, con brd_json=1
 * para recibir JSON ya parseado). Cada llamada exitosa gasta 1 crédito del cupo mensual.
 */
export class BrightDataProvider implements SearchProvider {
  readonly id = "brightdata";
  readonly paid = true;
  private readonly endpoint: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: Options) {
    if (!options.apiKey || !options.zone) throw new Error("BrightData: faltan apiKey y zone");
    this.endpoint = options.endpoint ?? "https://api.brightdata.com/request";
    this.fetchFn = options.fetchFn ?? fetch;
  }

  supports(country: string): boolean {
    return country in MARKETS;
  }

  async search(query: SearchQuery, signal: AbortSignal): Promise<RawOffer[]> {
    const market = MARKETS[query.country];
    if (!market) return [];

    const target = new URL("https://www.google.com/search");
    target.searchParams.set("q", query.gtin ?? query.query); // con GTIN se busca por código
    target.searchParams.set("tbm", "shop");
    target.searchParams.set("gl", market.gl);
    target.searchParams.set("hl", market.hl);
    target.searchParams.set("brd_json", "1");

    const response = await this.fetchFn(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.options.apiKey}`,
      },
      body: JSON.stringify({ zone: this.options.zone, url: target.toString(), format: "raw" }),
      signal,
    });

    // El mensaje de error NUNCA incluye la clave ni los encabezados.
    if (!response.ok) throw new Error(`Bright Data respondió HTTP ${response.status}`);

    // La respuesta pesa cerca de 1 MB (trae las miniaturas incrustadas): se distingue una descarga cortada o
    // demasiado lenta de un cuerpo que de verdad no es JSON, para que el diagnóstico no mienta.
    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new Error(
        signal.aborted
          ? "Bright Data tardó demasiado en responder (se cortó la descarga por el tiempo máximo)"
          : "Bright Data cortó la respuesta antes de terminar",
      );
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Error(`Bright Data devolvió algo que no es JSON (${text.length} bytes)`);
    }
    return this.parse(body, market.currency);
  }

  /** Convierte la respuesta en ofertas. Falla con ruido si el formato cambió (no devuelve vacío en silencio). */
  private parse(body: unknown, localCurrency: string): RawOffer[] {
    if (!body || typeof body !== "object") throw new Error("Bright Data: respuesta inesperada");
    const data = body as Record<string, unknown>;

    const items = data.shopping;
    if (items === undefined) {
      // Una búsqueda sin resultados trae la sección "general" pero ninguna lista de compras
      if (data.general && typeof data.general === "object") return [];
      throw new Error("Bright Data: la respuesta no trae la lista 'shopping'");
    }
    if (!Array.isArray(items)) throw new Error("Bright Data: 'shopping' no es una lista");
    if (items.length === 0) return [];

    const offers: RawOffer[] = [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const it = item as Record<string, unknown>;

      const priced = parsePriceText(it.price, localCurrency);
      const url = [it.link, it.url, it.product_link].find((v): v is string => typeof v === "string");
      const title = typeof it.title === "string" ? it.title : "";
      const shop = typeof it.shop === "string" ? it.shop : "";
      if (!priced || !url || !title || !shop) continue; // sin enlace o precio fiable, la oferta no sirve

      // Google Shopping entrega la miniatura incrustada (`image`, y la misma repetida en `image_base64`)
      const imageUrl = acceptImage(it.image) ?? acceptImage(it.image_base64);

      offers.push({
        storeName: shop,
        title,
        url,
        price: priced.price,
        currency: priced.currency,
        ...(imageUrl && { imageUrl }),
      });
    }

    // Había resultados pero ninguno utilizable: casi seguro cambió el formato (por ejemplo sin
    // enlaces). Se reporta como ERROR, así la cadena puede pasar al respaldo y queda registrado.
    if (offers.length === 0) {
      throw new Error("Bright Data: ningún resultado trae enlace y precio utilizables");
    }
    return offers;
  }
}
