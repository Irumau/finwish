import type { FastifyInstance } from "fastify";
import { and, desc, eq, gte, isNull, or } from "drizzle-orm";
import { db, productPriceHistory, products, savedPriceSql, wishlistItems } from "@finwish/database";
import { idParamSchema } from "@finwish/shared-types";
import { authenticate } from "../auth/authenticate";

const HISTORY_DAYS = 365;
/** Hay un punto por día (y uno más por cada cambio en el día): con esto sobra para un año. */
const MAX_POINTS = 1000;

export default async function priceHistoryRoutes(app: FastifyInstance) {
  // Historial de precio del producto de un deseo. En la moneda de la tienda, sin convertir: con la tasa de hoy
  // un precio viejo quedaría deformado.
  app.get("/wishlist/items/:id/price-history", { preHandler: authenticate }, async (request, reply) => {
    const params = idParamSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ details: params.error.issues });

    const [row] = await db
      .select({
        productId: products.id,
        currency: products.currency,
        savedAt: wishlistItems.createdAt,
        savedPrice: savedPriceSql(),
      })
      .from(wishlistItems)
      .innerJoin(products, eq(products.id, wishlistItems.productId))
      .where(and(eq(wishlistItems.id, params.data.id), eq(wishlistItems.userId, request.user.sub)));
    if (!row) return reply.code(404).send({ message: "Ítem no encontrado" });

    const points = row.currency
      ? await db
          .select({ price: productPriceHistory.price, recordedAt: productPriceHistory.recordedAt })
          .from(productPriceHistory)
          .where(
            and(
              eq(productPriceHistory.productId, row.productId),
              // Si la tienda cambió de moneda, los precios anteriores no se pueden comparar
              or(isNull(productPriceHistory.currency), eq(productPriceHistory.currency, row.currency)),
              gte(productPriceHistory.recordedAt, new Date(Date.now() - HISTORY_DAYS * 24 * 3600 * 1000)),
            ),
          )
          .orderBy(desc(productPriceHistory.recordedAt))
          .limit(MAX_POINTS)
      : [];

    return reply.send({ currency: row.currency, savedPrice: row.savedPrice, savedAt: row.savedAt, points: points.reverse() });
  });
}
