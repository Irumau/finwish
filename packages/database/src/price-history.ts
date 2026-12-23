import { sql } from 'drizzle-orm';
import { products, wishlistItems } from './schema';

/**
 * Precio que tenía el producto cuando el usuario guardó el deseo: el último punto del historial hasta ese momento o,
 * si todavía no había ninguno (el producto se leyó después de guardarlo), el primero que se registró.
 * Solo mira puntos en la moneda actual del producto. Es la única definición: la usan la API y el worker.
 * Requiere una consulta que una `wishlist_items` con `products`.
 */
export function savedPriceSql() {
  const sameCurrency = sql`h.product_id = ${products.id} and coalesce(h.currency, ${products.currency}) = ${products.currency}`;
  return sql<string | null>`coalesce(
    (select h.price from product_price_history h where ${sameCurrency} and h.recorded_at <= ${wishlistItems.createdAt} order by h.recorded_at desc limit 1),
    (select h.price from product_price_history h where ${sameCurrency} order by h.recorded_at asc limit 1)
  )`;
}
