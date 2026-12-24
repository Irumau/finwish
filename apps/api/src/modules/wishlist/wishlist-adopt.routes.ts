import type { FastifyInstance } from "fastify";
import { and, eq, isNull } from "drizzle-orm";
import { db, productPriceHistory, products, relatedOffers, savingsGoals, users, wishlistItems } from "@finwish/database";
import { adoptOfferSchema, idParamSchema } from "@finwish/shared-types";
import { authenticate } from "../auth/authenticate";
import { PRODUCTS_PER_DAY, TOO_MANY_PRODUCTS, withinDailyLimit } from "../../lib/daily-limit";
import { getRatesSafe } from "../currency/currency.service";
import { convertCents } from "../currency/convert";
import { fromCents, toCents } from "../../lib/money";
import { isUniqueViolation } from "../../lib/db-errors";
import { hashProductUrl, normalizeUrl } from "../../lib/url";
import { enqueueRelatedProducts } from "../../queues/related-products.queue";
import { findItemView } from "./wishlist.queries";

export default async function wishlistAdoptRoutes(app: FastifyInstance) {
  /**
   * Se queda con una oferta de la hoja de alternativas SIN volver a leer la página de la tienda:
   * la oferta ya trae título, precio, tienda, enlace e imagen. El cliente solo indica cuál (su URL);
   * los datos se toman de la oferta guardada por el worker, nunca de lo que mande el navegador,
   * porque el producto es global y un dato falso se lo mostraría a todos los usuarios.
   *  - add: la agrega como deseo nuevo.
   *  - replace: la agrega y quita el deseo actual, pasándole su meta de ahorro (y sus aportes), prioridad,
   *    precio deseado, fecha y notas. Todo en una transacción: si algo falla no se pierde nada.
   * El precio de la oferta puede tener unos días; el re-chequeo diario lo actualiza si la tienda lo permite.
   */
  app.post(
    "/wishlist/items/:id/offers/adopt",
    { preHandler: authenticate },
    async (request, reply) => {
      const params = idParamSchema.safeParse(request.params);
      if (!params.success) return reply.code(400).send({ details: params.error.issues });
      const body = adoptOfferSchema.safeParse(request.body);
      if (!body.success) return reply.code(400).send({ details: body.error.issues });

      const userId = request.user.sub;
      const { url, mode, adjustGoalTarget } = body.data;

      // El ítem de origen debe ser del usuario: si no, 404 (no se revela que existe)
      const [origin] = await db
        .select({
          item: wishlistItems,
          productUrlHash: products.urlHash,
          countryCode: users.countryCode,
          currencyCode: users.currencyCode,
        })
        .from(wishlistItems)
        .innerJoin(products, eq(products.id, wishlistItems.productId))
        .innerJoin(users, eq(users.id, wishlistItems.userId))
        .where(and(eq(wishlistItems.id, params.data.id), eq(wishlistItems.userId, userId)));
      if (!origin) return reply.code(404).send({ message: "Ítem no encontrado" });

      if (!(await withinDailyLimit("products", userId, PRODUCTS_PER_DAY))) return reply.code(429).send(TOO_MANY_PRODUCTS);

      if (mode === "replace" && origin.item.status !== "SAVING") {
        return reply.code(409).send({ message: "Solo se puede reemplazar un deseo que sigue en curso" });
      }

      // La oferta tiene que existir para ESE producto y el país del usuario
      const [offer] = await db
        .select()
        .from(relatedOffers)
        .where(
          and(
            eq(relatedOffers.productId, origin.item.productId),
            eq(relatedOffers.country, origin.countryCode.toUpperCase()),
            eq(relatedOffers.url, url),
          ),
        )
        .limit(1);
      if (!offer) {
        return reply.code(404).send({ message: "Esa oferta ya no está disponible. Abrí de nuevo las alternativas." });
      }

      let normalizedUrl: string;
      try {
        normalizedUrl = normalizeUrl(offer.url);
      } catch {
        return reply.code(422).send({ message: "El enlace de la oferta no es válido" });
      }
      const urlHash = hashProductUrl(offer.url); // misma identidad aunque la ficha de Google venga de otra búsqueda
      if (urlHash === origin.productUrlHash) {
        return reply.code(409).send({ message: "Esa oferta es el mismo producto que ya tenés" });
      }

      // Producto global: si ya existe y tiene precio se reutiliza TAL CUAL (no se pisan sus datos); si existe pero sin precio se completa con la oferta; si no existe se crea ya resuelto
      let [product] = await db.select().from(products).where(eq(products.urlHash, urlHash));
      if (!product) {
        const now = new Date();
        const [inserted] = await db
          .insert(products)
          .values({
            url: normalizedUrl,
            urlHash,
            storeName: offer.storeName,
            title: offer.title,
            imageUrl: offer.imageUrl,
            currentPrice: offer.price,
            currency: offer.currency,
            scrapeStatus: "COMPLETED",
            lastScrapedAt: now,
          })
          .onConflictDoNothing() // otra petición pudo crearlo justo ahora
          .returning();
        if (inserted) {
          // Primer punto del historial de precios; el re-chequeo diario agrega los siguientes
          await db.insert(productPriceHistory).values({ productId: inserted.id, price: offer.price, currency: offer.currency });
        }
        product = inserted ?? (await db.select().from(products).where(eq(products.urlHash, urlHash)))[0];
      } else if (product.currentPrice === null) {
        // El producto ya existía pero sin precio: un intento anterior de leer esa URL falló o leyó otra cosa
        // (por ejemplo una página de Google en vez de la tienda). Se completa con los datos de la oferta, que sí
        // los tiene. Solo si sigue sin precio (condición en el UPDATE): nunca se pisa un producto que ya tiene datos buenos.
        const now = new Date();
        const [healed] = await db
          .update(products)
          .set({
            storeName: offer.storeName,
            title: offer.title,
            imageUrl: offer.imageUrl,
            currentPrice: offer.price,
            currency: offer.currency,
            scrapeStatus: "COMPLETED",
            lastScrapedAt: now,
            updatedAt: now,
          })
          .where(and(eq(products.id, product.id), isNull(products.currentPrice)))
          .returning();
        if (healed) {
          await db.insert(productPriceHistory).values({ productId: healed.id, price: offer.price, currency: offer.currency });
          product = healed;
        }
      }
      if (!product) throw new Error("No se pudo obtener el producto");

      // Si el producto ya tenía precio pero no foto (por ejemplo, se guardó antes de que se conservaran las
      // miniaturas), se le agrega la de la oferta. Solo si sigue sin foto: nunca se pisa una que ya existe.
      if (product.imageUrl === null && offer.imageUrl) {
        await db
          .update(products)
          .set({ imageUrl: offer.imageUrl, updatedAt: new Date() })
          .where(and(eq(products.id, product.id), isNull(products.imageUrl)));
      }

      const [duplicate] = await db
        .select({ id: wishlistItems.id })
        .from(wishlistItems)
        .where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.productId, product.id)));
      if (duplicate) return reply.code(409).send({ message: "Ya tenés ese producto en tu lista" });

      const productId = product.id; // dentro de la transacción TypeScript pierde la certeza de que no es undefined
      const keep = mode === "replace" ? origin.item : null;

      // Nuevo objetivo de la meta (opcional): el precio de la oferta en la moneda del usuario, calculado acá con la
      // oferta guardada y las tasas del servidor; el cliente solo pide el ajuste, nunca manda el monto.
      const rates = await getRatesSafe();
      let newGoalTarget: string | null = null;
      if (keep?.savingsGoalId && adjustGoalTarget) {
        const cents =
          offer.currency === origin.currencyCode
            ? toCents(offer.price)
            : rates
              ? convertCents(toCents(offer.price), offer.currency, origin.currencyCode, rates)
              : null;
        if (cents !== null && cents > 0) newGoalTarget = fromCents(cents);
      }
      let newItemId: string;
      try {
        newItemId = await db.transaction(async (tx) => {
          // Primero se quita el actual: así su meta queda libre para vincularla al nuevo (una meta por ítem)
          if (keep) {
            await tx
              .delete(wishlistItems)
              .where(and(eq(wishlistItems.id, keep.id), eq(wishlistItems.userId, userId)));
          }
          const [created] = await tx
            .insert(wishlistItems)
            .values({
              userId,
              productId,
              ...(keep && {
                savingsGoalId: keep.savingsGoalId,
                desiredPrice: keep.desiredPrice,
                priority: keep.priority ?? undefined,
                targetDate: keep.targetDate,
                notes: keep.notes,
              }),
            })
            .returning({ id: wishlistItems.id });
          if (!created) throw new Error("No se pudo crear el ítem");
          if (keep?.savingsGoalId && newGoalTarget) {
            await tx
              .update(savingsGoals)
              .set({ targetAmount: newGoalTarget, updatedAt: new Date() })
              .where(and(eq(savingsGoals.id, keep.savingsGoalId), eq(savingsGoals.userId, userId)));
          }
          return created.id;
        });
      } catch (error) {
        if (isUniqueViolation(error)) return reply.code(409).send({ message: "Ya tenés ese producto en tu lista" });
        throw error;
      }

      // Para que el deseo nuevo tenga sus propias alternativas. Si falla, se pedirán al abrir "Ofertas".
      try {
        await enqueueRelatedProducts(productId, true);
      } catch (error) {
        request.log.error({ err: error }, "No se pudo encolar la búsqueda de ofertas");
      }

      const view = await findItemView(newItemId, userId, origin.currencyCode, rates);
      return reply.code(201).send({
        message: mode === "replace" ? "Deseo reemplazado" : "Ítem agregado a la wishlist",
        item: view,
        replacedItemId: keep ? keep.id : null,
      });
    },
  );
}
