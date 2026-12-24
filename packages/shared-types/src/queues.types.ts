import type { PriceAlertKind } from "./price-alerts";

// Nombres de colas y forma de los trabajos. Los comparten la API (productor)
// y el worker (consumidor), así que viven aquí. BullMQ no admite ":" en los nombres.
export const QUEUE_NAMES = {
  urlScrape: "url-scrape-queue",
  relatedProducts: "related-products-queue",
  maintenance: "maintenance-queue", // tareas programadas: revisión diaria de precios y tasas de cambio
  email: "email-queue", // correos transaccionales (verificación, recuperación de contraseña)
} as const;

/** `recheck`: revisión periódica de un producto ya resuelto (nunca lo degrada si la tienda falla). */
/** `helperCheck`: el producto quedó en manos del ayudante de la PC; ver si lo tomó ("claimed") o si lo terminó ("done"). */
export type UrlScrapeJobData = { productId: string; recheck?: boolean; helperCheck?: "claimed" | "done" };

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
  /** Va al correo NUEVO, para confirmarlo antes de cambiarlo. */
  | { type: "change-email"; to: string; firstName: string; code: string; expiresInMinutes: number }
  | { type: "create-password"; to: string; firstName: string; code: string; expiresInMinutes: number }
  | { type: "password-changed"; to: string; firstName: string }
  /** Va al correo ANTERIOR. `newEmail` ya viene enmascarado ("m***@gmail.com"). */
  | { type: "email-changed"; to: string; firstName: string; newEmail: string }
  | {
      type: "price-alert";
      to: string;
      firstName: string;
      kind: PriceAlertKind;
      title: string;
      storeName: string | null;
      /** Precio de hoy y precio de cuando se guardó el deseo, en la moneda de la tienda. */
      price: string;
      savedPrice: string | null;
      currency: string;
      /** El precio que el usuario quiere pagar, en su moneda. */
      desiredPrice: string | null;
      userCurrency: string;
    };
