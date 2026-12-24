import { isShortLink } from "@finwish/shared-types";

/**
 * Tiendas que el ayudante abre en la PC. Es una lista cerrada a propósito: los enlaces los pega cualquier usuario, y
 * esta computadora no debe abrir páginas desconocidas. Temu no está: siempre muestra un captcha.
 */
const COUNTRY = String.raw`(com|com\.[a-z]{2}|co\.[a-z]{2}|[a-z]{2})`;
const STORES = ["mercadolibre", "mercadolivre", "amazon", "aliexpress", "shein"].map(
  (name) => new RegExp(String.raw`(^|\.)${name}\.${COUNTRY}$`, "i"),
);

/** Nombre de la tienda si el ayudante puede abrir ese enlace, o null. */
export function knownStore(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.port !== "") return null;
    if (isShortLink(rawUrl)) return url.hostname.replace(/^www\./, ""); // redirige a una de esas tiendas
    return STORES.some((store) => store.test(url.hostname)) ? url.hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Render revisa los precios una vez por día: lo que lleva más de esto sin leerse es lo que no pudo. */
export const STALE_AFTER_MS = 24 * HOUR;

/** Espera antes de volver a probar un producto que falló: cada vez más. */
export const retryDelay = (failures: number) => [1, 6, 24][Math.min(failures, 3) - 1]! * HOUR;

/** Dos bloqueos seguidos de una tienda: se la deja tranquila un buen rato en vez de insistir. */
export const BLOCKS_TO_PAUSE = 2;
export const STORE_PAUSE_MS = 6 * HOUR;

/** Entre página y página, de a una y sin apuro. */
export const pageGap = (random = Math.random()) => 6_000 + Math.round(random * 6_000);

/**
 * Cada cuánto se mira la base. Neon se duerme a los 5 minutos y su plan gratis cuenta las horas despierto: sin
 * movimiento (y sin buzón de avisos: con él alcanza una vez por hora, para los precios) se mira cada 10 minutos; recién abierto, o si hace poco hubo productos nuevos, cada uno.
 */
export const pollDelay = (sinceLastNew: number, listening = false) =>
  listening ? HOUR : sinceLastNew < 30 * MINUTE ? MINUTE : 10 * MINUTE;
