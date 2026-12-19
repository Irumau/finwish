import { Queue } from "bullmq";
import { QUEUE_NAMES, type EmailJobData } from "@finwish/shared-types";
import { queueConnection } from "./connection";

/**
 * Cola email-queue: la API solo ENCOLA; el worker arma el correo y lo envía por SMTP.
 * Los trabajos llevan el código en claro, así que los terminados se borran de inmediato
 * y los fallidos a la hora (no quedan códigos dando vueltas en Redis).
 */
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

export async function enqueueEmail(data: EmailJobData) {
  await emailQueue.add(data.type, data);
}
