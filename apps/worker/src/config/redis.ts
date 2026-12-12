import type { ConnectionOptions } from "bullmq";
import { env } from "./env";

/**
 * Opciones de conexión para BullMQ. Al pasarle opciones (y no un cliente ya creado),
 * BullMQ configura por sí mismo lo que el Worker necesita (maxRetriesPerRequest: null).
 */
function redisConnectionFromUrl(urlString: string): ConnectionOptions {
  const url = new URL(urlString);
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 6379,
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) : undefined,
    ...(url.protocol === "rediss:" && { tls: {} }),
  };
}

export const queueConnection = redisConnectionFromUrl(env.REDIS_URL);
