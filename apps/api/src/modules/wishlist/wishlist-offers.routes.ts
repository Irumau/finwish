import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import { db, products, relatedOffers, users, wishlistItems } from "@finwish/database";
import { idParamSchema, offersSummaryKey, offersSummarySchema } from "@finwish/shared-types";
import { authenticate } from "../auth/authenticate";
import { getRatesSafe } from "../currency/currency.service";
import { enqueueRelatedProducts } from "../../queues/related-products.queue";
import { redis } from "../../config/redis";
import { toRelatedOfferView } from "./wishlist.mapper";

/** Pasado este tiempo se pide al worker que revise las ofertas (él decide si de verdad busca de nuevo). */
const REFRESH_AFTER_MS = 12 * 60 * 60 * 1000;

export default async function wishlistOffersRoutes(app: FastifyInstance) {
  // Ofertas más baratas de un ítem de la wishlist, en el país del usuario.
  // Separadas en `exact` (mismo producto) y `similar` (alternativas), de la más barata a la más cara.
  app.get(
    "/wishlist/items/:id/offers",
    { preHandler: authenticate },
    async (request, reply) => {
      const params = idParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ details: params.error.issues });
      }
      const userId = request.user.sub;

      // El ítem debe ser del usuario: si no, 404 (no se revela que existe)
      const [row] = await db
        .select({
          product: products,
          currencyCode: users.currencyCode,
          countryCode: users.countryCode,
        })
        .from(wishlistItems)
        .innerJoin(products, eq(products.id, wishlistItems.productId))
        .innerJoin(users, eq(users.id, wishlistItems.userId))
        .where(and(eq(wishlistItems.id, params.data.id), eq(wishlistItems.userId, userId)));
      if (!row) return reply.code(404).send({ message: "Ítem no encontrado" });

      const country = row.countryCode.toUpperCase();
      const offers = await db
        .select()
        .from(relatedOffers)
        .where(and(eq(relatedOffers.productId, row.product.id), eq(relatedOffers.country, country)))
        .orderBy(asc(relatedOffers.diffPct));

      const computedAt = offers[0]?.computedAt ?? null;

      // Ver las ofertas cuenta como "producto visto": si no hay datos o están viejos, se pide
      // al worker que los calcule. Si falla el encolado, se responde igual con lo que hay.
      let refreshing = false;
      const stale = !computedAt || Date.now() - computedAt.getTime() > REFRESH_AFTER_MS;
      if (stale && row.product.scrapeStatus === "COMPLETED") {
        try {
          // "finished": ya se buscó hace poco y no hay nada nuevo que esperar: el cliente deja de preguntar.
          refreshing = (await enqueueRelatedProducts(row.product.id, true)) !== "finished";
        } catch (error) {
          request.log.error({ err: error }, "No se pudo encolar la búsqueda de ofertas");
        }
      }

      // Resumen de la última búsqueda (lo deja el worker). Si falta o está dañado, simplemente no se muestra.
      let summary: ReturnType<typeof offersSummarySchema.parse> | null = null;
      try {
        const raw = await redis.get(offersSummaryKey(row.product.id, country));
        const parsed = raw ? offersSummarySchema.safeParse(JSON.parse(raw)) : null;
        summary = parsed?.success ? parsed.data : null;
      } catch {
        summary = null;
      }

      const rates = await getRatesSafe();
      const views = offers.map((o) => toRelatedOfferView(o, row.currencyCode, rates));

      return reply.send({
        country,
        computedAt,
        refreshing,
        summary,
        exact: views.filter((o) => o.match === "exact"),
        similar: views.filter((o) => o.match === "similar"),
      });
    },
  );
}
