import { Redis } from "ioredis";
import { env } from "./env";

/**
 * Cliente Redis para uso general del worker (caché, contadores, candados).
 * Es distinto de la conexión de BullMQ, que gestiona la suya propia.
 */
export const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 3 });
redis.on("error", (error) => console.error("[redis]", error.message));
