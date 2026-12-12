// Nombres de colas y forma de los trabajos. Los comparten la API (productor)
// y el worker (consumidor), así que viven aquí. BullMQ no admite ":" en los nombres.
export const QUEUE_NAMES = {
  urlScrape: "url-scrape-queue",
} as const;

export type UrlScrapeJobData = { productId: string };
