import { db, savedPriceSql, users, products, savingsGoals, wishlistContributions, wishlistItems } from "@finwish/database";
import { PACE_DAYS } from "@finwish/shared-types";
import { and, count, eq, sql, sum } from "drizzle-orm";
import { toWishlistItemView, type GoalTotals } from "./wishlist.mapper";
import type { RatesSnapshot } from "../currency/exchange-rate.provider";

// Consultas compartidas por las rutas de wishlist (ítems y datos manuales).

/** Lo que hace falta saber de los aportes de una meta: el total y el ritmo reciente. Va con un join a los aportes. */
export const goalTotals = {
  saved: sum(wishlistContributions.amount),
  recent: sql<string | null>`sum(${wishlistContributions.amount}) filter (where ${wishlistContributions.contributionDate} >= now() - make_interval(days => ${PACE_DAYS}::int))`,
  contributions: count(wishlistContributions.id),
  ageDays: sql<number>`coalesce(extract(epoch from now() - min(${wishlistContributions.contributionDate})) / 86400, 0)`.mapWith(Number),
};

export async function getGoalTotals(goalId: string, userId: string): Promise<GoalTotals> {
  const [row] = await db
    .select(goalTotals)
    .from(wishlistContributions)
    .where(and(eq(wishlistContributions.savingsGoalId, goalId), eq(wishlistContributions.userId, userId)));
  return row ?? { saved: null, recent: null, contributions: 0, ageDays: 0 };
}

/** Ítem + producto + meta (si hay) + ahorro de la meta. Falta .where() y .groupBy(). */
export function itemsQuery() {
  return db
    .select({
      item: wishlistItems,
      product: products,
      goal: savingsGoals,
      totals: goalTotals,
      savedPrice: savedPriceSql(),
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

/** Meta del usuario (id y estado) o null si no existe o es de otro. */
export async function findOwnGoal(goalId: string, userId: string) {
  const [goal] = await db
    .select({ id: savingsGoals.id, status: savingsGoals.status })
    .from(savingsGoals)
    .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)));
  return goal ?? null;
}
