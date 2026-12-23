import { Queue } from "bullmq";
import { QUEUE_NAMES } from "@finwish/shared-types";
import { env } from "../config/env";
import { queueConnection } from "../config/redis";
import { redis } from "../config/redis-client";

export const maintenanceQueue = new Queue(QUEUE_NAMES.maintenance, {
  connection: queueConnection,
  defaultJobOptions: { removeOnComplete: { age: 24 * 3600 }, removeOnFail: { age: 7 * 24 * 3600 } },
});

maintenanceQueue.on("error", (error) => {
  console.error("[queue:maintenance]", error.message);
});

/**
 * Registra las tareas programadas. `upsertJobScheduler` es idempotente: al reiniciar el worker
 * (o levantar varios) la tarea sigue siendo UNA sola y se actualiza si cambió el horario.
 */
export async function registerSchedulers() {
  const repeat = { tz: env.SCHEDULE_TZ };

  await maintenanceQueue.upsertJobScheduler(
    "price-check",
    { ...repeat, pattern: env.PRICE_CHECK_CRON },
    { name: "price-check", opts: { attempts: 2, backoff: { type: "exponential", delay: 60_000 } } },
  );
  await maintenanceQueue.upsertJobScheduler(
    "fx-sync",
    { ...repeat, pattern: env.FX_SYNC_CRON },
    { name: "fx-sync", opts: { attempts: 3, backoff: { type: "exponential", delay: 60_000 } } },
  );
  await maintenanceQueue.upsertJobScheduler(
    "recurring-records",
    { ...repeat, pattern: env.RECURRING_CRON },
    { name: "recurring-records", opts: { attempts: 2, backoff: { type: "exponential", delay: 60_000 } } },
  );
  // Al arrancar, ponerse al día con lo que venció mientras el worker estaba apagado
  await maintenanceQueue.add("recurring-records", {}, { attempts: 2, backoff: { type: "exponential", delay: 60_000 } });

  // Primer arranque (o Redis vacío): no esperar hasta 6 horas para tener tasas.
  if (!(await redis.exists("fx:usd:last"))) {
    await maintenanceQueue.add("fx-sync", {}, { jobId: "fx-sync-boot", attempts: 3, backoff: { type: "exponential", delay: 60_000 } });
  }
}
