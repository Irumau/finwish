import type { Job } from "bullmq";
import type { EmailJobData } from "@finwish/shared-types";
import { sendEmail } from "../email/mailer";

/** Si el SMTP falla, la excepción hace que BullMQ reintente (3 intentos con espera creciente). */
export async function processEmail(job: Job<EmailJobData>): Promise<void> {
  await sendEmail(job.data);
}
