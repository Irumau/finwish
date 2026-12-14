// Nombres de colas y forma de los trabajos. Los comparten la API (productor)
// y el worker (consumidor), así que viven aquí. BullMQ no admite ":" en los nombres.
export const QUEUE_NAMES = {
  urlScrape: "url-scrape-queue",
  relatedProducts: "related-products-queue",
  maintenance: "maintenance-queue", // tareas programadas: revisión diaria de precios y tasas de cambio
} as const;

/** `recheck`: revisión periódica de un producto ya resuelto (nunca lo degrada si la tienda falla). */
export type UrlScrapeJobData = { productId: string; recheck?: boolean };

/** Buscar ofertas más baratas de un producto (se lanza tras un scrapeo exitoso). */
export type RelatedProductsJobData = { productId: string; recentlyViewed?: boolean };
