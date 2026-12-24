import type { FastifyInstance } from "fastify";
import { db, products, savingsGoals, wishlistItems } from "@finwish/database";
import { and, desc, eq, ne } from "drizzle-orm";
import { authenticate } from "../auth/authenticate";
import {
  createWishlistItemSchema,
  idParamSchema,
  listWishlistItemsQuerySchema,
  resolveShortLink,
  updateWishlistItemSchema,
} from "@finwish/shared-types";
import { normalizeUrl, hashUrl } from "../../lib/url";
import { isUniqueViolation } from "../../lib/db-errors";
import { findItemView, findOwnGoal, getUserCurrency, itemsQuery } from "./wishlist.queries";
import { toWishlistItemView } from "./wishlist.mapper";
import { enqueueUrlScrape } from "../../queues/url-scrape.queue";
import { enqueueRelatedProducts } from "../../queues/related-products.queue";
import { PRODUCTS_PER_DAY, TOO_MANY_PRODUCTS, withinDailyLimit } from "../../lib/daily-limit";
import { getRatesSafe } from "../currency/currency.service";

const GOAL_NOT_ACTIVE = { message: "Esa meta ya se completó con una compra: no se puede usar en otro deseo" };

export default async function wishlistItemsRoutes(app: FastifyInstance) {
  // ---------- POST: agregar un ítem (solo con el enlace) ----------
  // Responde 202 si el producto está pendiente de scraping (el worker completa título,
  // imagen y precio en segundo plano) y 201 si el producto ya estaba resuelto.
  app.post(
    "/wishlist/items",
    { preHandler: authenticate, config: { rateLimit: { max: 15, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const result = createWishlistItemSchema.safeParse(request.body);
      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const userId = request.user.sub;
      const { url, savingsGoalId, desiredPrice, priority, targetDate, notes } =
        result.data;

      // 1. Normalizar la URL (puede lanzar si el protocolo no es http/https)
      let normalizedUrl: string;
      try {
        normalizedUrl = normalizeUrl(url);
      } catch {
        return reply.code(400).send({ message: "URL no válida" });
      }
      if (!(await withinDailyLimit("products", userId, PRODUCTS_PER_DAY))) return reply.code(429).send(TOO_MANY_PRODUCTS);
      // Enlace de "Compartir" (meli.la): se guarda la dirección real, así el mismo producto no queda repetido.
      // Si no se puede averiguar, queda el corto y lo termina de leer el ayudante de la PC.
      normalizedUrl = (await resolveShortLink(url)) ?? normalizedUrl;
      const urlHash = hashUrl(normalizedUrl);

      // 2. Moneda base del usuario
      const userCurrency = await getUserCurrency(userId);
      if (!userCurrency) {
        return reply.code(404).send({ message: "Usuario no encontrado" });
      }

      // 3. Si viene meta: del usuario y no vinculada a otro ítem
      if (savingsGoalId) {
        const goal = await findOwnGoal(savingsGoalId, userId);
        if (!goal) {
          return reply
            .code(404)
            .send({ message: "Meta de ahorro no encontrada" });
        }
        if (goal.status !== "ACTIVE") return reply.code(409).send(GOAL_NOT_ACTIVE);
        const [linked] = await db
          .select({ id: wishlistItems.id })
          .from(wishlistItems)
          .where(eq(wishlistItems.savingsGoalId, savingsGoalId));
        if (linked) {
          return reply
            .code(409)
            .send({ message: "La meta ya está vinculada a otro ítem" });
        }
      }

      // 4. Producto global: reutilizar si existe; si no, crearlo PENDING (sin datos todavía)
      let [product] = await db
        .select()
        .from(products)
        .where(eq(products.urlHash, urlHash));

      if (product) {
        const [duplicate] = await db
          .select({ id: wishlistItems.id })
          .from(wishlistItems)
          .where(
            and(
              eq(wishlistItems.userId, userId),
              eq(wishlistItems.productId, product.id),
            ),
          );
        if (duplicate) {
          return reply
            .code(409)
            .send({ message: "Ya tienes este producto en tu wishlist" });
        }
      } else {
        const [inserted] = await db
          .insert(products)
          .values({ url: normalizedUrl, urlHash, currency: null }) // scrapeStatus: PENDING por defecto
          .onConflictDoNothing() // otra request pudo crearlo justo ahora
          .returning();

        product =
          inserted ??
          (
            await db
              .select()
              .from(products)
              .where(eq(products.urlHash, urlHash))
          )[0];
      }
      if (!product) throw new Error("No se pudo obtener el producto");

      // 5. Insertar el ítem
      try {
        const [item] = await db
          .insert(wishlistItems)
          .values({
            userId,
            productId: product.id,
            savingsGoalId,
            desiredPrice: desiredPrice?.toFixed(2),
            priority,
            targetDate,
            notes,
          })
          .returning();
        if (!item) throw new Error("No se pudo crear el ítem");

        // 6. Si el producto sigue pendiente, encolar el scraping. Si Redis falla, el ítem
        //    ya está creado: se registra el error y la respuesta sigue (un proceso
        //    periódico reintentará los productos pendientes).
        if (product.scrapeStatus === "PENDING") {
          try {
            await enqueueUrlScrape(product.id);
          } catch (error) {
            request.log.error({ err: error }, "No se pudo encolar el scraping");
          }
        } else if (product.scrapeStatus === "COMPLETED") {
          // Producto ya resuelto (lo agregó otro usuario): puede faltar buscar ofertas para el
          // país de este usuario. El worker decide si de verdad hace falta (caché y presupuesto).
          try {
            await enqueueRelatedProducts(product.id, true);
          } catch (error) {
            request.log.error({ err: error }, "No se pudo encolar la búsqueda de ofertas");
          }
        }

        const view = await findItemView(
          item.id,
          userId,
          userCurrency,
          await getRatesSafe(),
        );
        const pending = product.scrapeStatus === "PENDING";
        return reply.code(pending ? 202 : 201).send({
          message: pending
            ? "Ítem agregado: estamos obteniendo los datos del producto"
            : "Ítem agregado a la wishlist",
          item: view,
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          return reply
            .code(409)
            .send({ message: "La meta ya está vinculada a otro ítem" });
        }
        throw error;
      }
    },
  );

  // ---------- GET: listar ----------
  app.get(
    "/wishlist/items",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = listWishlistItemsQuerySchema.safeParse(request.query);
      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const userId = request.user.sub;
      const { status, limit, offset } = result.data;

      const userCurrency = await getUserCurrency(userId);
      if (!userCurrency) {
        return reply.code(404).send({ message: "Usuario no encontrado" });
      }

      const rates = await getRatesSafe(); // una sola consulta de tasas para todos los ítems

      const rows = await itemsQuery()
        .where(
          and(
            eq(wishlistItems.userId, userId),
            status ? eq(wishlistItems.status, status) : undefined,
          ),
        )
        .groupBy(wishlistItems.id, products.id, savingsGoals.id)
        .orderBy(desc(wishlistItems.createdAt))
        .limit(limit)
        .offset(offset);

      return reply.send({
        items: rows.map((row) => toWishlistItemView(row, userCurrency, rates)),
        limit,
        offset,
      });
    },
  );

  // ---------- GET: detalle ----------
  app.get(
    "/wishlist/items/:id",
    { preHandler: authenticate },
    async (request, reply) => {
      const params = idParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ details: params.error.issues });
      }

      const userId = request.user.sub;
      const userCurrency = await getUserCurrency(userId);
      if (!userCurrency) {
        return reply.code(404).send({ message: "Usuario no encontrado" });
      }

      const item = await findItemView(
        params.data.id,
        userId,
        userCurrency,
        await getRatesSafe(),
      );
      if (!item) {
        return reply.code(404).send({ message: "Ítem no encontrado" });
      }

      return reply.send({ item });
    },
  );

  // ---------- PATCH: editar ----------
  app.patch(
    "/wishlist/items/:id",
    { preHandler: authenticate },
    async (request, reply) => {
      const params = idParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ details: params.error.issues });
      }
      const body = updateWishlistItemSchema.safeParse(request.body);
      if (!body.success) {
        return reply.code(400).send({ details: body.error.issues });
      }

      const userId = request.user.sub;
      const itemId = params.data.id;
      const { desiredPrice, ...rest } = body.data;

      const userCurrency = await getUserCurrency(userId);
      if (!userCurrency) {
        return reply.code(404).send({ message: "Usuario no encontrado" });
      }

      // 1. El ítem debe ser del usuario
      const [existing] = await db
        .select({ id: wishlistItems.id, savingsGoalId: wishlistItems.savingsGoalId })
        .from(wishlistItems)
        .where(
          and(eq(wishlistItems.id, itemId), eq(wishlistItems.userId, userId)),
        );
      if (!existing) {
        return reply.code(404).send({ message: "Ítem no encontrado" });
      }

      // 2. Si vincula una meta (no null): del usuario y libre
      if (rest.savingsGoalId) {
        const goal = await findOwnGoal(rest.savingsGoalId, userId);
        if (!goal) {
          return reply
            .code(404)
            .send({ message: "Meta de ahorro no encontrada" });
        }
        // Lo ahorrado en una meta completada ya se usó en una compra: no financia otro deseo
        if (goal.status !== "ACTIVE" && rest.savingsGoalId !== existing.savingsGoalId) {
          return reply.code(409).send(GOAL_NOT_ACTIVE);
        }
        const [linked] = await db
          .select({ id: wishlistItems.id })
          .from(wishlistItems)
          .where(
            and(
              eq(wishlistItems.savingsGoalId, rest.savingsGoalId),
              ne(wishlistItems.id, itemId),
            ),
          );
        if (linked) {
          return reply
            .code(409)
            .send({ message: "La meta ya está vinculada a otro ítem" });
        }
      }

      // 3. Actualizar
      try {
        await db
          .update(wishlistItems)
          .set({
            ...rest, // priority, status, targetDate, notes, savingsGoalId (null limpia)
            ...(desiredPrice !== undefined && {
              desiredPrice: desiredPrice === null ? null : desiredPrice.toFixed(2),
            }),
            updatedAt: new Date(),
          })
          .where(
            and(eq(wishlistItems.id, itemId), eq(wishlistItems.userId, userId)),
          );

        // Comprado -> su meta pasa a COMPLETED; si se deshace (vuelve a SAVING) y la meta seguía COMPLETED, vuelve a ACTIVE.
        // Una meta ARCHIVED no se toca. (Si en el mismo pedido se desvincula la meta, no hay nada que sincronizar.)
        const goalId = rest.savingsGoalId === undefined ? existing.savingsGoalId : rest.savingsGoalId;
        if (goalId && (rest.status === "PURCHASED" || rest.status === "SAVING")) {
          const [from, to] = rest.status === "PURCHASED" ? (["ACTIVE", "COMPLETED"] as const) : (["COMPLETED", "ACTIVE"] as const);
          await db
            .update(savingsGoals)
            .set({ status: to, updatedAt: new Date() })
            .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId), eq(savingsGoals.status, from)));
        }
      } catch (error) {
        if (isUniqueViolation(error)) {
          return reply
            .code(409)
            .send({ message: "La meta ya está vinculada a otro ítem" });
        }
        throw error;
      }

      const item = await findItemView(
        itemId,
        userId,
        userCurrency,
        await getRatesSafe(),
      );
      return reply.send({ item });
    },
  );

  // ---------- DELETE ----------
  app.delete(
    "/wishlist/items/:id",
    { preHandler: authenticate },
    async (request, reply) => {
      const params = idParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ details: params.error.issues });
      }

      const userId = request.user.sub;

      // Solo borra el ítem: el producto (global) y la meta de ahorro se conservan
      const deleted = await db
        .delete(wishlistItems)
        .where(
          and(
            eq(wishlistItems.id, params.data.id),
            eq(wishlistItems.userId, userId),
          ),
        )
        .returning({ id: wishlistItems.id });

      if (deleted.length === 0) {
        return reply.code(404).send({ message: "Ítem no encontrado" });
      }

      return reply.code(204).send();
    },
  );
}
