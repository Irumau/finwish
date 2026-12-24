import { redis } from "../config/redis";

/**
 * Cuenta un uso del día y dice si todavía está dentro del tope de esa persona. Es para lo que gasta cuota de servicios
 * pagos (leer un producto, buscar ofertas). Si Redis no responde se deja pasar: es un freno al abuso, no un permiso.
 */
export async function withinDailyLimit(action: string, userId: string, max: number): Promise<boolean> {
  const key = `daily:${action}:${userId}:${new Date().toISOString().slice(0, 10)}`;
  try {
    const used = await redis.incr(key);
    if (used === 1) await redis.expire(key, 24 * 3600);
    return used <= max;
  } catch {
    return true;
  }
}

/** Productos que una persona puede sumar por día, a mano o desde una oferta. */
export const PRODUCTS_PER_DAY = 40;
export const TOO_MANY_PRODUCTS = { message: "Llegaste al máximo de productos por hoy. Mañana podés seguir agregando." };
