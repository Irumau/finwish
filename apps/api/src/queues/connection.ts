import type { ConnectionOptions } from "bullmq";
import { env } from "../config/env";

/**
 * BullMQ abre sus propias conexiones a Redis a partir de estas opciones
 * (así configura por sí mismo lo que necesita cada Queue). Es independiente
 * del cliente `redis` de config/redis.ts, que usan las sesiones y el caché.
 */
export function redisConnectionFromUrl(urlString: string): ConnectionOptions {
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
