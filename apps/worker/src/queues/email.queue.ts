import { Queue } from "bullmq";
import { QUEUE_NAMES, type EmailJobData } from "@finwish/shared-types";
import { queueConnection } from "../config/redis";

/** Mismas opciones que la cola de la API: el worker también encola correos (avisos de precio). */
export const emailQueue = new Queue<EmailJobData>(QUEUE_NAMES.email, {
  connection: queueConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: true,
    removeOnFail: { age: 3600 },
  },
});

emailQueue.on("error", (error) => {
  console.error("[queue:email]", error.message);
});
