import type { FastifyInstance } from "fastify";
import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { db, priceAlerts, products, wishlistItems } from "@finwish/database";
import { NOTIFICATIONS_DAYS, NOTIFICATIONS_LIMIT, notificationIdsSchema } from "@finwish/shared-types";
import { productImagePath } from "../../lib/product-image";
import { authenticate } from "../auth/authenticate";

export default async function notificationRoutes(app: FastifyInstance) {
  // Bandeja de avisos de precio: los del último mes que no borró. Solo de deseos en curso: si ya lo compró, que haya
  // bajado no le sirve.
  app.get("/notifications", { preHandler: authenticate }, async (request, reply) => {
    const embedded = sql<boolean>`coalesce(${products.imageUrl} like 'data:%', false)`;
    const rows = await db
      .select({
        id: priceAlerts.id,
        itemId: priceAlerts.wishlistItemId,
        kind: priceAlerts.kind,
        title: products.title,
        storeName: products.storeName,
        url: products.url,
        // La foto incrustada pesa cientos de KB: no se trae de la base, el cliente la pide aparte
        imageUrl: sql<string | null>`case when ${embedded} then null else ${products.imageUrl} end`,
        embedded,
        productId: products.id,
        price: priceAlerts.price,
        currency: priceAlerts.currency,
        savedPrice: priceAlerts.savedPrice,
        currentPrice: sql<string | null>`case when ${products.currency} = ${priceAlerts.currency} then ${products.currentPrice} end`,
        createdAt: priceAlerts.createdAt,
        readAt: priceAlerts.readAt,
      })
      .from(priceAlerts)
      .innerJoin(wishlistItems, eq(wishlistItems.id, priceAlerts.wishlistItemId))
      .innerJoin(products, eq(products.id, wishlistItems.productId))
      .where(
        and(
          eq(priceAlerts.userId, request.user.sub),
          eq(wishlistItems.status, "SAVING"),
          isNull(priceAlerts.dismissedAt),
          gte(priceAlerts.createdAt, new Date(Date.now() - NOTIFICATIONS_DAYS * 24 * 3600 * 1000)),
        ),
      )
      .orderBy(desc(priceAlerts.createdAt))
      .limit(NOTIFICATIONS_LIMIT);

    return reply.send({
      notifications: rows.map(({ embedded, productId, readAt, ...row }) => ({
        ...row,
        imageUrl: embedded ? productImagePath(productId) : row.imageUrl,
        read: readAt !== null,
      })),
    });
  });

  // Marca como vistos los avisos que la pantalla ya mostró. Los ids de otra persona se ignoran.
  app.post("/notifications/read", { preHandler: authenticate }, async (request, reply) => {
    const result = notificationIdsSchema.safeParse(request.body);
    if (!result.success) return reply.code(400).send({ details: result.error.issues });
    await db
      .update(priceAlerts)
      .set({ readAt: new Date() })
      .where(and(eq(priceAlerts.userId, request.user.sub), inArray(priceAlerts.id, result.data.ids), isNull(priceAlerts.readAt)));
    return reply.code(204).send();
  });

  // Borra avisos de la bandeja. Solo se ocultan (ver `dismissedAt`). Los ids de otra persona se ignoran.
  app.post("/notifications/dismiss", { preHandler: authenticate }, async (request, reply) => {
    const result = notificationIdsSchema.safeParse(request.body);
    if (!result.success) return reply.code(400).send({ details: result.error.issues });
    await db
      .update(priceAlerts)
      .set({ dismissedAt: new Date() })
      .where(and(eq(priceAlerts.userId, request.user.sub), inArray(priceAlerts.id, result.data.ids), isNull(priceAlerts.dismissedAt)));
    return reply.code(204).send();
  });
}
