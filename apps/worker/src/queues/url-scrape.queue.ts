import { Queue } from "bullmq";
import { QUEUE_NAMES, type UrlScrapeJobData } from "@finwish/shared-types";
import { queueConnection } from "../config/redis";

/** Mismas opciones que la cola de la API: el worker también encola (re-chequeos diarios). */
export const urlScrapeQueue = new Queue<UrlScrapeJobData>(QUEUE_NAMES.urlScrape, {
  connection: queueConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: { age: 3600 },
    removeOnFail: { age: 24 * 3600 },
  },
});

urlScrapeQueue.on("error", (error) => {
  console.error("[queue:url-scrape]", error.message);
});
