import { db, users, products, savingsGoals, wishlistContributions, wishlistItems } from "@finwish/database";
import { and, eq, sum } from "drizzle-orm";
import { toWishlistItemView } from "./wishlist.mapper";
import type { RatesSnapshot } from "../currency/exchange-rate.provider";

// Consultas compartidas por las rutas de wishlist (ítems y datos manuales).

/** Ítem + producto + meta (si hay) + ahorro de la meta. Falta .where() y .groupBy(). */
export function itemsQuery() {
  return db
    .select({
      item: wishlistItems,
      product: products,
      goal: savingsGoals,
      saved: sum(wishlistContributions.amount),
    })
    .from(wishlistItems)
    .innerJoin(products, eq(products.id, wishlistItems.productId))
    .leftJoin(savingsGoals, eq(savingsGoals.id, wishlistItems.savingsGoalId))
    .leftJoin(
      wishlistContributions,
      eq(wishlistContributions.savingsGoalId, savingsGoals.id),
    );
}

export async function findItemView(
  itemId: string,
  userId: string,
  currency: string,
  rates: RatesSnapshot | null,
) {
  const [row] = await itemsQuery()
    .where(and(eq(wishlistItems.id, itemId), eq(wishlistItems.userId, userId)))
    .groupBy(wishlistItems.id, products.id, savingsGoals.id);
  return row ? toWishlistItemView(row, currency, rates) : null;
}

export async function getUserCurrency(userId: string) {
  const [user] = await db
    .select({ currencyCode: users.currencyCode })
    .from(users)
    .where(eq(users.id, userId));
  return user?.currencyCode ?? null;
}

/** La meta debe ser del usuario. Devuelve su id o null. */
export async function findOwnGoalId(goalId: string, userId: string) {
  const [goal] = await db
    .select({ id: savingsGoals.id })
    .from(savingsGoals)
    .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)));
  return goal?.id ?? null;
}
