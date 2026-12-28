import { chromium, type Browser, type BrowserContext } from "playwright";
import { FetchError, assertPublicUrl } from "../lib/safe-fetch";
import { Semaphore } from "../lib/semaphore";
import { withTimeLimit } from "../lib/time-limit";
import { amazonCurrencyCookie } from "./amazon-currency";
import { looksBlocked } from "./blocked-page";
import type { ScrapeData } from "./level1-http.scraper";
import type { Level2Scraper } from "./level2";
import { parseProductPage } from "./site-extractors";

type Options = {
  allowPrivateHosts: boolean; // solo pruebas locales
  maxConcurrent?: number;
  navTimeoutMs?: number;
};

const HOST_CHECK_TTL_MS = 60_000;
const RETRY_LAUNCH_AFTER_MS = 10 * 60_000;

/**
 * Nivel 2 gratuito: abre la página en un Chromium real (ejecuta el JavaScript de la tienda).
 *
 * Seguridad: antes de navegar se valida el destino, y CADA petición que hace la página
 * (redirecciones, scripts, iframes) se revisa contra la misma lista de direcciones prohibidas.
 * Límite conocido: el navegador resuelve el DNS por su cuenta, así que un ataque de "DNS rebinding"
 * muy dirigido podría evadir esa revisión; por eso el worker no debe tener acceso a redes internas.
 *
 * Mala suerte posible: las tiendas con protección fuerte (Amazon, Temu, Shein) suelen detectar
 * un navegador automatizado desde una IP común y mostrar un captcha. En ese caso falla y se pasa al
 * siguiente scraper de la cascada.
 */
export class PlaywrightScraper implements Level2Scraper {
  readonly id = "playwright";
  readonly paid = false;
  readonly timeoutMs = 40_000;

  private launching: Promise<Browser> | null = null;
  private unavailableUntil = 0;
  private readonly semaphore: Semaphore;
  private readonly hostChecks = new Map<string, { ok: boolean; expires: number }>();

  constructor(private readonly options: Options) {
    this.semaphore = new Semaphore(options.maxConcurrent ?? 2);
  }

  private getBrowser(): Promise<Browser> {
    if (Date.now() < this.unavailableUntil) {
      return Promise.reject(new Error("Chromium no disponible (se reintentará en unos minutos)"));
    }
    if (!this.launching) {
      this.launching = chromium
        .launch({ headless: true, args: ["--disable-blink-features=AutomationControlled"] })
        .then((browser) => {
          browser.on("disconnected", () => {
            this.launching = null;
          });
          return browser;
        })
        .catch((error: unknown) => {
          this.launching = null;
          this.unavailableUntil = Date.now() + RETRY_LAUNCH_AFTER_MS;
          const first = (error instanceof Error ? error.message : String(error)).split("\n")[0];
          throw new Error(`No se pudo iniciar Chromium (${first}). Instalalo con: pnpm --filter @finwish/worker exec playwright install chromium`);
        });
    }
    return this.launching;
  }

  /** Cada petición de la página se revisa; el resultado por host se recuerda un minuto. */
  private async allowRequest(rawUrl: string): Promise<boolean> {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return false;
    }
    if (url.protocol === "data:" || url.protocol === "blob:" || url.protocol === "about:") return true;
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;

    const cached = this.hostChecks.get(url.host);
    if (cached && cached.expires > Date.now()) return cached.ok;
    let ok = true;
    try {
      await assertPublicUrl(rawUrl, this.options.allowPrivateHosts);
    } catch {
      ok = false;
    }
    this.hostChecks.set(url.host, { ok, expires: Date.now() + HOST_CHECK_TTL_MS });
    return ok;
  }

  /** Descarga la página ya renderizada. Lo usa `scrape` y la herramienta de diagnóstico. */
  async renderHtml(url: string, signal: AbortSignal): Promise<{ html: string; finalUrl: string; status: number | null; text: string }> {
    await assertPublicUrl(url, this.options.allowPrivateHosts);
    const release = await this.semaphore.acquire();
    let context: BrowserContext | undefined;
    const onAbort = () => void context?.close().catch(() => {});
    try {
      signal.throwIfAborted();
      const browser = await this.getBrowser();
      // User-Agent con la versión REAL del Chromium (sin "HeadlessChrome", que delata al robot)
      const major = browser.version().split(".")[0];
      context = await browser.newContext({
        userAgent: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`,
        locale: "es-AR",
        timezoneId: "America/Argentina/Buenos_Aires",
        viewport: { width: 1366, height: 768 },
        serviceWorkers: "block",
        acceptDownloads: false,
      });
      signal.addEventListener("abort", onAbort, { once: true });
      await context.addInitScript("Object.defineProperty(navigator, 'webdriver', { get: () => undefined });");
      await context.route("**/*", async (route) => {
        const request = route.request();
        const type = request.resourceType();
        if (type === "image" || type === "media" || type === "font") return route.abort(); // ahorra tiempo y datos
        if (!(await this.allowRequest(request.url()))) return route.abort("blockedbyclient");
        return route.continue();
      });

      const cookie = amazonCurrencyCookie(new URL(url));
      if (cookie) await context.addCookies([{ ...cookie, url: new URL("/", url).toString() }]);

      const page = await context.newPage();
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: this.options.navTimeoutMs ?? 25_000 });
      await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {}); // deja correr el JS de la tienda
      await page.waitForTimeout(1_500); // las SPA (Temu, Shein) pintan el precio después de la última request
      // Como texto: el worker no compila con los tipos del navegador (lib "dom"), y esto corre DENTRO de la página
      const text = String(await page.evaluate("document.body ? document.body.innerText : ''").catch(() => ""));
      return { html: await page.content(), finalUrl: page.url(), status: response?.status() ?? null, text: text.slice(0, 30_000) };
    } finally {
      signal.removeEventListener("abort", onAbort);
      await context?.close().catch(() => {});
      release();
    }
  }

  async scrape(url: string, signal: AbortSignal): Promise<ScrapeData> {
    const { html, finalUrl, status, text } = await this.renderHtml(url, signal);
    if (looksBlocked(html, status, text, finalUrl)) throw new FetchError("La tienda bloqueó el navegador (captcha o acceso denegado)", "http", 403);
    return withTimeLimit(() => parseProductPage(html, finalUrl));
  }

  async close() {
    const browser = await this.launching?.catch(() => null);
    await browser?.close().catch(() => {});
    this.launching = null;
  }
}
