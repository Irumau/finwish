import { and, eq, lte } from "drizzle-orm";
import { db, recurringRecords } from "@finwish/database";
import { occurrencesUntil } from "@finwish/shared-types";
import { toCents } from "../../lib/money";
import { convertToBase } from "../currency/currency.service";

/** Gastos que se van a anotar solos entre `from` y `to`, en centavos de la moneda base y con la tasa de hoy. */
export async function upcomingExpenseCents(userId: string, baseCurrency: string, from: string, to: string): Promise<number> {
  const rows = await db
    .select()
    .from(recurringRecords)
    .where(and(eq(recurringRecords.userId, userId), eq(recurringRecords.type, "EXPENSE"), lte(recurringRecords.nextDate, to)));

  let total = 0;
  for (const row of rows) {
    const times = occurrencesUntil(row.startDate, row.frequency, row.nextDate, to).filter((day) => day >= from).length;
    if (times === 0) continue;
    const converted = await convertToBase(toCents(row.amount), row.currency, baseCurrency);
    total += (converted?.baseCents ?? 0) * times;
  }
  return total;
}
