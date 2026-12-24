/**
 * Ayudante: completa desde esta PC los productos que el servidor no pudo leer (Mercado Libre frena a los servidores y
 * el alojamiento gratis no tiene lugar para Chromium). Duerme hasta que el servidor le avisa, abre cada página y guarda los datos.
 *   pnpm ayudante              queda andando hasta Ctrl+C
 *   pnpm ayudante --una-vez    una sola pasada
 *   pnpm ayudante --configurar crea el canal para que el servidor lo despierte
 * No manda correos ni busca ofertas: de eso se sigue ocupando el servidor. Si una tienda pide verificación, no insiste.
 */
import { createTopic, helperTopic } from "./env"; // primero: apunta la base a producción
import { setTimeout as sleep } from "node:timers/promises";
import { and, asc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { db, pool, products, wishlistItems, type Product } from "@finwish/database";
import { saveFirstRead, saveRecheck } from "../jobs/save-product";
import { FetchError } from "../lib/safe-fetch";
import { PlaywrightScraper } from "../scrapers/level2-playwright.scraper";
import { BLOCKS_TO_PAUSE, knownStore, pageGap, pollDelay, retryDelay, STALE_AFTER_MS, STORE_PAUSE_MS } from "./policy";
import { listen } from "./wake";

if (process.argv.includes("--configurar")) {
  const channel = createTopic();
  console.log(`Canal creado y guardado en .env.production.

En Render: finwish → Environment → Add Environment Variable
  Key:   HELPER_TOPIC
  Value: ${channel}

Funciona como una contraseña: no lo publiques ni lo subas al repo. Después de guardarlo en Render, corré: pnpm ayudante`);
  process.exit(0);
}

const once = process.argv.includes("--una-vez");
const browser = new PlaywrightScraper({ allowPrivateHosts: false, maxConcurrent: 1 });
const stop = new AbortController();
const topic = once ? null : helperTopic();

const failures = new Map<string, { count: number; retryAt: number }>(); // por producto
const blocks = new Map<string, { count: number; until: number }>(); // por tienda
let lastNew = Date.now(); // recién abierto se mira seguido: lo más común es prenderlo porque alguien está agregando algo
let lastOpened = 0; // cuándo se abrió la última página
let connected = false; // al canal de avisos
let called = false; // llegó un aviso (o Enter) y todavía no se atendió
let sleeping = new AbortController();
const wakeUp = () => {
  called = true;
  sleeping.abort();
};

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
          inArray(products.scrapeStatus, ["PENDING", "NEEDS_MANUAL_INPUT"]),
          and(eq(products.scrapeStatus, "COMPLETED"), lt(products.lastScrapedAt, new Date(Date.now() - STALE_AFTER_MS))),
        ),
      ),
    )
    .orderBy(asc(products.lastScrapedAt));
  const order = { PENDING: 0, NEEDS_MANUAL_INPUT: 1, FAILED: 1, COMPLETED: 2 }; // alguien está mirando la pantalla, primero
  const waiting = (p: Product) => order[p.scrapeStatus];
  return rows.filter((p) => knownStore(p.url) !== null).sort((a, b) => waiting(a) - waiting(b));
}

// Los PENDING se prueban siempre: alguien lo acaba de agregar o tocó "Reintentar"
const canTry = (product: Product, store: string) =>
  (product.scrapeStatus === "PENDING" || Date.now() >= (failures.get(product.id)?.retryAt ?? 0)) && Date.now() >= (blocks.get(store)?.until ?? 0);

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
  } else if ((await saveFirstRead(product.id, data)) !== "COMPLETED") {
    return; // el servidor lo resolvió mientras tanto, o quedó incompleto
  }
  failures.delete(product.id);
  blocks.delete(store);
  say(`✓ ${store}: ${(data.title ?? product.title ?? "producto").slice(0, 60)} · ${price} ${currency}`);
}

/** Avisa al servidor que esta PC los tomó: así espera en vez de pedir que se completen a mano. */
async function claim(list: Product[]) {
  const ids = list.filter((product) => product.scrapeStatus === "PENDING").map((product) => product.id);
  if (ids.length === 0) return;
  await db
    .update(products)
    .set({ lastScrapedAt: new Date() })
    .where(and(inArray(products.id, ids), eq(products.scrapeStatus, "PENDING"), isNull(products.lastScrapedAt)));
}

/** No se pudo: que se pueda completar a mano ya, sin esperar a que el servidor se canse. */
async function giveUp(product: Product) {
  if (product.scrapeStatus !== "PENDING") return;
  await db
    .update(products)
    .set({ scrapeStatus: "NEEDS_MANUAL_INPUT", updatedAt: new Date() })
    .where(and(eq(products.id, product.id), eq(products.scrapeStatus, "PENDING")));
}

async function round() {
  const list = await pending();
  const ready = list.filter((product) => canTry(product, knownStore(product.url)!));
  const later = list.length - ready.length;
  const retry = later > 0 ? ` (${later} que falló antes se reintenta más tarde)` : "";
  say(ready.length > 0 ? `${ready.length} para leer${retry}` : `Nada nuevo para leer${retry}`);
  await claim(ready);
  for (const product of list) {
    if (stop.signal.aborted) return;
    const store = knownStore(product.url)!;
    if (!canTry(product, store)) continue;
    const rest = lastOpened + pageGap() - Date.now();
    if (rest > 0) await sleep(rest, undefined, { signal: stop.signal });
    if (product.scrapeStatus !== "COMPLETED") lastNew = Date.now();
    try {
      await read(product, store).finally(() => (lastOpened = Date.now()));
    } catch (error) {
      if (stop.signal.aborted) return;
      // Sin navegador no hay nada que hacer: se avisa y se termina en vez de fallar con cada producto
      if (error instanceof Error && error.message.startsWith("No se pudo iniciar Chromium")) throw error;
      fail(product, store, error);
      await giveUp(product);
    }
    if (called) return; // entró otro mientras tanto: se vuelve a mirar la lista, que lo pone primero
  }
}

async function main() {
  say(once ? "Ayudante: una pasada por la base de producción" : "Ayudante en marcha. Dejá esta ventana abierta. Enter: mirar ahora. Ctrl+C: cortar.");
  let lastWait = 0;
  while (!stop.signal.aborted) {
    let failed = false;
    try {
      await round();
    } catch (error) {
      if (stop.signal.aborted) break;
      if (once || (error instanceof Error && error.message.startsWith("No se pudo iniciar Chromium"))) throw error;
      failed = true;
      say("No se pudo consultar la base (¿internet?). Se vuelve a probar en 2 minutos.");
    }
    if (once) break;
    if (called) {
      called = false;
      await sleep(1_000, undefined, { signal: stop.signal }).catch(() => {}); // varios avisos juntos se atienden de una vez
      continue;
    }
    const wait = failed ? 120_000 : pollDelay(Date.now() - lastNew, connected);
    if (!failed && connected) say("Durmiendo: me despierto cuando alguien agregue un producto.");
    else if (!failed && wait !== lastWait) say(`Vuelvo a mirar cada ${wait === 60_000 ? "minuto" : `${wait / 60_000} minutos`}.`);
    lastWait = wait;
    sleeping = new AbortController();
    await sleep(wait, undefined, { signal: AbortSignal.any([stop.signal, sleeping.signal]) }).catch(() => {});
    called = false;
  }
}

if (!once) {
  process.stdin.on("data", () => {
    failures.clear(); // si alguien lo pide a mano, también se vuelve a probar lo que falló
    wakeUp();
  });
  if (topic) {
    void listen(
      topic,
      {
        wake: () => {
          say("¡Alguien agregó un producto!");
          wakeUp();
        },
        status: (value) => {
          connected = value;
          say(value ? "Conectado al canal de avisos." : "Sin conexión con el canal de avisos: mientras tanto miro la base cada tanto.");
          wakeUp();
        },
      },
      stop.signal,
    );
  } else {
    say("Todavía no hay canal de avisos: voy a mirar la base cada tanto. Para que duerma y se despierte solo: pnpm ayudante --configurar");
  }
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
