// Nombres de colas y forma de los trabajos. Los comparten la API (productor)
// y el worker (consumidor), así que viven aquí. BullMQ no admite ":" en los nombres.
export const QUEUE_NAMES = {
  urlScrape: "url-scrape-queue",
  relatedProducts: "related-products-queue",
  maintenance: "maintenance-queue", // tareas programadas: revisión diaria de precios y tasas de cambio
  email: "email-queue", // correos transaccionales (verificación, recuperación de contraseña)
} as const;

/** `recheck`: revisión periódica de un producto ya resuelto (nunca lo degrada si la tienda falla). */
export type UrlScrapeJobData = { productId: string; recheck?: boolean };

/** Buscar ofertas más baratas de un producto (se lanza tras un scrapeo exitoso). */
export type RelatedProductsJobData = { productId: string; recentlyViewed?: boolean };

/**
 * Correo a enviar. La API solo encola; el worker arma el HTML y lo manda por SMTP.
 * Los códigos viajan en claro por Redis por poco tiempo (los trabajos terminados se borran al instante).
 */
/**
 * Clave de Redis donde el worker deja el resumen de la última búsqueda de ofertas de un producto en un país
 * (cuántas ofertas llegaron y cuántas descartó cada filtro). La API lo lee para explicarle al usuario por qué no hay alternativas.
 */
export const offersSummaryKey = (productId: string, country: string) => `offers:summary:${productId}:${country}`;

export type EmailJobData =
  | { type: "verify-email"; to: string; firstName: string; code: string; expiresInMinutes: number }
  | { type: "reset-password"; to: string; firstName: string; code: string; expiresInMinutes: number }
  | { type: "password-changed"; to: string; firstName: string };
