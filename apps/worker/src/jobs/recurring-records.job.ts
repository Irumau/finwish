import { and, eq, sql } from "drizzle-orm";
import { db, financialRecords, recurringRecords, users } from "@finwish/database";
import { dayRange, nextOccurrence, occurrencesUntil, todayIn } from "@finwish/shared-types";
import { redis } from "../config/redis-client";
import { loadRates, type UsdRates } from "../offers/fx";

const NOON = 12 * 3_600_000;
const due = sql`${recurringRecords.nextDate} <= (now() at time zone ${recurringRecords.timeZone})::date`;

/**
 * Anota los movimientos que se repiten cuya fecha ya llegó, en la hora local de cada persona. Corre cada hora y al
 * arrancar: si el worker estuvo apagado, se pone al día con todas las fechas que faltaron.
 * No puede duplicar: cada repetición es única en la base y se avanza `next_date` en la misma transacción.
 */
export async function processRecurringRecords() {
  const pending = await db.select({ id: recurringRecords.id }).from(recurringRecords).where(due);
  if (pending.length === 0) return { recorded: 0, skipped: 0 };

  const rates = await loadRates(redis);
  let recorded = 0;
  let skipped = 0;
  for (const { id } of pending) {
    try {
      const count = await recordDue(id, rates);
      if (count === null) skipped++;
      else recorded += count;
    } catch (error) {
      // Uno que falla no frena a los demás; se reintenta en la próxima hora
      skipped++;
      console.warn(`[recurring] ${id}: ${error instanceof Error ? error.message : "error"}`);
    }
  }
  console.log(`[recurring] ${recorded} anotados, ${skipped} para la próxima`);
  return { recorded, skipped };
}

/** Anota todo lo vencido de uno. null = falta la tasa de cambio: queda para la próxima pasada. */
async function recordDue(id: string, rates: UsdRates | null): Promise<number | null> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ recurring: recurringRecords, baseCurrency: users.currencyCode })
      .from(recurringRecords)
      .innerJoin(users, eq(users.id, recurringRecords.userId))
      .where(and(eq(recurringRecords.id, id), due))
      .for("update", { of: recurringRecords, skipLocked: true });
    if (!row) return 0; // lo tomó otro worker, se editó o se borró
    const { recurring, baseCurrency } = row;

    const rate = rateToBase(recurring.currency, baseCurrency, rates);
    if (rate === null) return null;
    const cents = Math.round(Number(recurring.amount) * 100);
    const baseCents = Math.max(1, Math.round(cents * rate));

    const today = todayIn(recurring.timeZone);
    const days = occurrencesUntil(recurring.startDate, recurring.frequency, recurring.nextDate, today);
    const inserted = await tx
      .insert(financialRecords)
      .values(
        days.map((day) => ({
          userId: recurring.userId,
          type: recurring.type,
          bucketType: recurring.bucketType,
          category: recurring.category,
          description: recurring.description,
          amount: (baseCents / 100).toFixed(2),
          originalAmount: recurring.amount,
          originalCurrency: recurring.currency,
          exchangeRateUsed: rate.toFixed(6),
          transactionDate: new Date(dayRange(day, recurring.timeZone).start.getTime() + NOON),
          recurringId: recurring.id,
          occurrenceDate: day,
          isAutomatic: true,
        })),
      )
      .onConflictDoNothing({ target: [financialRecords.recurringId, financialRecords.occurrenceDate] })
      .returning({ id: financialRecords.id });
    await tx
      .update(recurringRecords)
      .set({ nextDate: nextOccurrence(recurring.startDate, recurring.frequency, today) })
      .where(eq(recurringRecords.id, id));
    return inserted.length;
  });
}

function rateToBase(from: string, base: string, rates: UsdRates | null): number | null {
  if (from === base) return 1;
  const rateFrom = rates?.[from];
  const rateBase = rates?.[base];
  return rateFrom && rateBase ? rateBase / rateFrom : null;
}
