import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db, priceAlerts, productPriceHistory, products, savedPriceSql, users, wishlistItems } from "@finwish/database";
import { decidePriceAlert } from "@finwish/shared-types";
import { redis } from "../config/redis-client";
import { loadRates, makeConvert } from "../offers/fx";
import { emailQueue } from "../queues/email.queue";

/**
 * Avisa a quienes tienen el producto en su lista si el precio actual lo amerita (regla: `decidePriceAlert`): siempre en
 * la bandeja de la app y, si lo quieren y confirmaron su dirección, también por correo.
 * Se llama después de guardar un precio nuevo. Devuelve cuántos avisos dejó.
 */
export async function sendPriceAlerts(productId: string): Promise<number> {
  const rows = await db
    .select({
      itemId: wishlistItems.id,
      desiredPrice: wishlistItems.desiredPrice,
      savedPrice: savedPriceSql(),
      title: products.title,
      storeName: products.storeName,
      price: products.currentPrice,
      currency: products.currency,
      userId: users.id,
      email: users.email,
      // Nunca se escribe a un correo sin confirmar
      wantsEmail: sql<boolean>`${users.priceAlertsEmail} and ${users.emailVerifiedAt} is not null`,
      firstName: users.firstName,
      userCurrency: users.currencyCode,
    })
    .from(wishlistItems)
    .innerJoin(products, eq(products.id, wishlistItems.productId))
    .innerJoin(users, eq(users.id, wishlistItems.userId))
    .where(
      and(
        eq(wishlistItems.productId, productId),
        eq(wishlistItems.status, "SAVING"),
      ),
    );
  if (rows.length === 0) return 0;

  const alerts = await db
    .select()
    .from(priceAlerts)
    .where(inArray(priceAlerts.wishlistItemId, rows.map((r) => r.itemId)))
    .orderBy(desc(priceAlerts.createdAt));
  const oldest = alerts[alerts.length - 1]?.createdAt;
  // Los puntos solo hacen falta para saber si el precio volvió a subir después de un aviso
  const points = oldest
    ? await db
        .select()
        .from(productPriceHistory)
        .where(and(eq(productPriceHistory.productId, productId), gte(productPriceHistory.recordedAt, oldest)))
    : [];
  const convert = makeConvert(await loadRates(redis).catch(() => null));

  let sent = 0;
  for (const row of rows) {
    const { price, currency } = row;
    if (price === null || currency === null || !(Number(price) > 0)) continue;

    const kind = decidePriceAlert({
      price: Number(price),
      savedPrice: row.savedPrice === null ? null : Number(row.savedPrice),
      targetPrice: row.desiredPrice === null ? null : convert(Number(row.desiredPrice), row.userCurrency, currency),
      desiredPrice: row.desiredPrice,
      sent: alerts
        .filter((a) => a.wishlistItemId === row.itemId && a.currency === currency)
        .map((a) => ({ kind: a.kind, price: Number(a.price), desiredPrice: a.desiredPrice, sentAt: a.createdAt })),
      history: points
        .filter((p) => (p.currency ?? currency) === currency)
        .map((p) => ({ price: Number(p.price), recordedAt: p.recordedAt ?? new Date(0) })),
    });
    if (!kind) continue;

    const [alert] = await db
      .insert(priceAlerts)
      .values({ userId: row.userId, wishlistItemId: row.itemId, kind, price, currency, desiredPrice: row.desiredPrice, savedPrice: row.savedPrice })
      .returning({ id: priceAlerts.id });
    if (!alert) continue;
    sent++;
    if (!row.wantsEmail) continue;
    try {
      await emailQueue.add(
        "price-alert",
        {
          type: "price-alert",
          to: row.email,
          firstName: row.firstName,
          kind,
          title: row.title ?? "Un producto de tu lista",
          storeName: row.storeName,
          price,
          savedPrice: row.savedPrice,
          currency,
          desiredPrice: row.desiredPrice,
          userCurrency: row.userCurrency,
        },
        { jobId: `price-alert-${alert.id}` },
      );
    } catch (error) {
      // No salió: se borra el registro para que el próximo chequeo lo vuelva a intentar
      await db.delete(priceAlerts).where(eq(priceAlerts.id, alert.id));
      throw error;
    }
  }
  if (sent > 0) console.log(`[alertas] ${sent} aviso(s) de precio para el producto ${productId}`);
  return sent;
}

/** Igual, pero un fallo acá nunca rompe el trabajo que guardó el precio (ni hace que BullMQ lo repita). */
export async function trySendPriceAlerts(productId: string): Promise<void> {
  try {
    await sendPriceAlerts(productId);
  } catch (error) {
    console.warn(`[alertas] no se pudo avisar del producto ${productId}:`, (error as Error).message);
  }
}

/** Revisa todos los productos en listas activas con el precio YA guardado (no lee las tiendas). Para pruebas manuales. */
export async function sendAllPriceAlerts() {
  const rows = await db
    .selectDistinct({ id: wishlistItems.productId })
    .from(wishlistItems)
    .where(eq(wishlistItems.status, "SAVING"));
  let sent = 0;
  for (const row of rows) sent += await sendPriceAlerts(row.id);
  return { products: rows.length, sent };
}
