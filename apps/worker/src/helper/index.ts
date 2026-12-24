/**
 * Ayudante: completa desde esta PC los productos que el servidor no pudo leer (Mercado Libre frena a los servidores y
 * el alojamiento gratis no tiene lugar para Chromium). Mira la base de producción, abre cada página y guarda los datos.
 *   pnpm ayudante              queda andando hasta Ctrl+C
 *   pnpm ayudante --una-vez    una sola pasada
 * No manda correos ni busca ofertas: de eso se sigue ocupando el servidor. Si una tienda pide verificación, no insiste.
 */
import "./env"; // primero: apunta la base a producción
import { setTimeout as sleep } from "node:timers/promises";
import { and, asc, eq, inArray, lt, or } from "drizzle-orm";
import { db, pool, products, wishlistItems, type Product } from "@finwish/database";
import { saveFirstRead, saveRecheck } from "../jobs/save-product";
import { FetchError } from "../lib/safe-fetch";
import { PlaywrightScraper } from "../scrapers/level2-playwright.scraper";
import { BLOCKS_TO_PAUSE, knownStore, pageGap, pollDelay, retryDelay, STALE_AFTER_MS, STORE_PAUSE_MS } from "./policy";

const once = process.argv.includes("--una-vez");
const browser = new PlaywrightScraper({ allowPrivateHosts: false, maxConcurrent: 1 });
const stop = new AbortController();

const failures = new Map<string, { count: number; retryAt: number }>(); // por producto
const blocks = new Map<string, { count: number; until: number }>(); // por tienda
let lastNew = Date.now(); // recién abierto se mira seguido: lo más común es prenderlo porque alguien está agregando algo
let wake = new AbortController(); // Enter: mirar ya

const time = () => new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
const say = (message: string) => console.log(`[${time()}] ${message}`);

/** Lo que falta leer: primero los que esperan sus datos, después los precios sin revisar hace más de un día. */
async function pending(): Promise<Product[]> {
  const inLists = db.select({ id: wishlistItems.productId }).from(wishlistItems).where(eq(wishlistItems.status, "SAVING"));
  const rows = await db
    .select()
    .from(products)
    .where(
      and(
        inArray(products.id, inLists),
        or(
          eq(products.scrapeStatus, "NEEDS_MANUAL_INPUT"),
          and(eq(products.scrapeStatus, "COMPLETED"), lt(products.lastScrapedAt, new Date(Date.now() - STALE_AFTER_MS))),
        ),
      ),
    )
    .orderBy(asc(products.lastScrapedAt));
  const waiting = (p: Product) => (p.scrapeStatus === "NEEDS_MANUAL_INPUT" ? 0 : 1);
  return rows.filter((p) => knownStore(p.url) !== null).sort((a, b) => waiting(a) - waiting(b));
}

const canTry = (product: Product, store: string) =>
  Date.now() >= (failures.get(product.id)?.retryAt ?? 0) && Date.now() >= (blocks.get(store)?.until ?? 0);

function fail(product: Product, store: string, error: unknown) {
  const count = (failures.get(product.id)?.count ?? 0) + 1;
  failures.set(product.id, { count, retryAt: Date.now() + retryDelay(count) });
  say(`✗ ${store}: ${error instanceof Error ? error.message.split("\n")[0] : "no se pudo leer"}. Se reintenta en ${retryDelay(count) / 3_600_000} h`);
  if (!(error instanceof FetchError) || error.status !== 403) return;
  const seen = (blocks.get(store)?.count ?? 0) + 1;
  const paused = seen >= BLOCKS_TO_PAUSE;
  blocks.set(store, { count: paused ? 0 : seen, until: paused ? Date.now() + STORE_PAUSE_MS : 0 });
  if (paused) say(`${store} está pidiendo verificación: se deja en pausa ${STORE_PAUSE_MS / 3_600_000} h`);
}

async function read(product: Product, store: string) {
  const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(browser.timeoutMs)]);
  const data = await browser.scrape(product.url, signal);
  const { price, currency } = data;
  if (price === undefined || currency === undefined || (product.scrapeStatus !== "COMPLETED" && !data.title)) {
    throw new Error("la página no trajo todos los datos");
  }
  if (product.scrapeStatus === "COMPLETED") {
    await saveRecheck(product, { ...data, price, currency });
  } else if ((await saveFirstRead(product.id, data, { onlyIfStatus: "NEEDS_MANUAL_INPUT" })) !== "COMPLETED") {
    return; // el servidor lo resolvió mientras tanto, o quedó incompleto
  }
  failures.delete(product.id);
  blocks.delete(store);
  say(`✓ ${store}: ${(data.title ?? product.title ?? "producto").slice(0, 60)} · ${price} ${currency}`);
}

async function round() {
  const list = await pending();
  const ready = list.filter((product) => canTry(product, knownStore(product.url)!));
  const later = list.length - ready.length;
  const retry = later > 0 ? ` (${later} que falló antes se reintenta más tarde)` : "";
  say(ready.length > 0 ? `${ready.length} para leer${retry}` : `Nada nuevo para leer${retry}`);
  let opened = 0;
  for (const product of list) {
    if (stop.signal.aborted) return;
    const store = knownStore(product.url)!;
    if (!canTry(product, store)) continue;
    if (opened++ > 0) await sleep(pageGap(), undefined, { signal: stop.signal });
    if (product.scrapeStatus === "NEEDS_MANUAL_INPUT") lastNew = Date.now();
    try {
      await read(product, store);
    } catch (error) {
      if (stop.signal.aborted) return;
      // Sin navegador no hay nada que hacer: se avisa y se termina en vez de fallar con cada producto
      if (error instanceof Error && error.message.startsWith("No se pudo iniciar Chromium")) throw error;
      fail(product, store, error);
    }
  }
}

async function main() {
  say(once ? "Ayudante: una pasada por la base de producción" : "Ayudante en marcha. Dejá esta ventana abierta. Enter: mirar ahora. Ctrl+C: cortar.");
  let lastWait = 0;
  while (!stop.signal.aborted) {
    try {
      await round();
    } catch (error) {
      if (stop.signal.aborted) break;
      if (once || (error instanceof Error && error.message.startsWith("No se pudo iniciar Chromium"))) throw error;
      say("No se pudo consultar la base (¿internet?). Se vuelve a probar en unos minutos.");
    }
    if (once) break;
    const wait = pollDelay(Date.now() - lastNew);
    if (wait !== lastWait) say(`Vuelvo a mirar cada ${wait === 60_000 ? "minuto" : `${wait / 60_000} minutos`}.`);
    lastWait = wait;
    wake = new AbortController();
    await sleep(wait, undefined, { signal: AbortSignal.any([stop.signal, wake.signal]) }).catch(() => {});
  }
}

if (!once) {
  process.stdin.on("data", () => {
    failures.clear(); // si alguien lo pide a mano, también se vuelve a probar lo que falló
    wake.abort();
  });
}
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => stop.abort());

try {
  await main();
} catch (error) {
  // Los errores de la base pueden arrastrar la consulta o la dirección: se muestra solo el código
  const message = error instanceof Error && error.message.startsWith("No se pudo iniciar Chromium") ? error.message : null;
  const code = (error as { cause?: { code?: string }; code?: string }).cause?.code ?? (error as { code?: string }).code;
  console.error(`[ayudante] ${message ?? `no se pudo usar la base de producción${code ? ` (${code})` : ""}`}`);
  process.exitCode = 1;
}
process.stdin.destroy(); // si no, el proceso queda esperando el teclado
await browser.close();
await pool.end();
say("Ayudante cerrado.");
