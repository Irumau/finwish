import type { FastifyInstance } from "fastify";
import { db, products, wishlistItems } from "@finwish/database";
import { and, eq } from "drizzle-orm";
import { idParamSchema, manualProductDataSchema } from "@finwish/shared-types";
import { authenticate } from "../auth/authenticate";
import { getRatesSafe } from "../currency/currency.service";
import { findItemView, getUserCurrency } from "./wishlist.queries";

/**
 * Carga manual de datos del producto (nivel 3 del TRD).
 * Cuando el scraper no pudo leer una tienda (captcha, bloqueo), el producto queda en
 * NEEDS_MANUAL_INPUT y el usuario escribe título, precio y moneda a mano.
 *
 * Reglas de diseño:
 *  - Los datos se guardan en el ÍTEM del usuario, no en el producto global: un precio equivocado
 *    (o falso) de una persona no puede cambiarle el semáforo a las demás.
 *  - Solo se puede cargar mientras el producto no tiene datos propios. Si ya los tiene, 409.
 *  - Todo se valida con Zod y el ítem debe ser del usuario (si no, 404 y no 403, para no revelar que existe).
 */
export default async function wishlistManualRoutes(app: FastifyInstance) {
  // ---------- PUT: cargar o corregir los datos a mano ----------
  app.put(
    "/wishlist/items/:id/manual-data",
    { preHandler: authenticate },
    async (request, reply) => {
      const params = idParamSchema.safeParse(request.params);
      if (!params.success) return reply.code(400).send({ details: params.error.issues });
      const body = manualProductDataSchema.safeParse(request.body);
      if (!body.success) return reply.code(400).send({ details: body.error.issues });

      const userId = request.user.sub;
      const itemId = params.data.id;

      const userCurrency = await getUserCurrency(userId);
      if (!userCurrency) return reply.code(404).send({ message: "Usuario no encontrado" });

      // El ítem debe ser del usuario; se trae el estado del producto en la misma consulta
      const [row] = await db
        .select({ id: wishlistItems.id, scrapeStatus: products.scrapeStatus })
        .from(wishlistItems)
        .innerJoin(products, eq(products.id, wishlistItems.productId))
        .where(and(eq(wishlistItems.id, itemId), eq(wishlistItems.userId, userId)));
      if (!row) return reply.code(404).send({ message: "Ítem no encontrado" });

      // Si el sistema ya obtuvo los datos (o aún los está buscando), no se permite pisarlos a mano
      if (row.scrapeStatus !== "NEEDS_MANUAL_INPUT" && row.scrapeStatus !== "FAILED") {
        return reply.code(409).send({
          message:
            row.scrapeStatus === "PENDING"
              ? "Todavía estamos obteniendo los datos del producto"
              : "Este producto ya tiene datos obtenidos automáticamente",
        });
      }

      const { title, price, currency } = body.data;
      await db
        .update(wishlistItems)
        .set({
          manualTitle: title ?? null,
          manualPrice: price.toFixed(2),
          manualCurrency: currency,
          updatedAt: new Date(),
        })
        .where(and(eq(wishlistItems.id, itemId), eq(wishlistItems.userId, userId)));

      const item = await findItemView(itemId, userId, userCurrency, await getRatesSafe());
      return reply.send({ item });
    },
  );

  // ---------- DELETE: borrar los datos manuales ----------
  app.delete(
    "/wishlist/items/:id/manual-data",
    { preHandler: authenticate },
    async (request, reply) => {
      const params = idParamSchema.safeParse(request.params);
      if (!params.success) return reply.code(400).send({ details: params.error.issues });

      const userId = request.user.sub;
      const itemId = params.data.id;

      const userCurrency = await getUserCurrency(userId);
      if (!userCurrency) return reply.code(404).send({ message: "Usuario no encontrado" });

      const cleared = await db
        .update(wishlistItems)
        .set({ manualTitle: null, manualPrice: null, manualCurrency: null, updatedAt: new Date() })
        .where(and(eq(wishlistItems.id, itemId), eq(wishlistItems.userId, userId)))
        .returning({ id: wishlistItems.id });
      if (cleared.length === 0) return reply.code(404).send({ message: "Ítem no encontrado" });

      const item = await findItemView(itemId, userId, userCurrency, await getRatesSafe());
      return reply.send({ item });
    },
  );
}
