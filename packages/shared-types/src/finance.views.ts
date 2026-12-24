import { z } from "zod";
import { BUCKET_TYPES, RECORD_TYPES } from "./finance.types";

// Lo que el API DEVUELVE para los movimientos. Los importes llegan como texto (ver wishlist.views.ts).
const money = z.string();

export const recordViewSchema = z.object({
  id: z.uuid(),
  type: z.enum(RECORD_TYPES),
  /** En la moneda base del usuario, con la tasa del día en que se anotó. */
  amount: money,
  originalAmount: money,
  originalCurrency: z.string(),
  bucketType: z.enum(BUCKET_TYPES),
  category: z.string(),
  description: z.string().nullable(),
  transactionDate: z.string(),
  /** El movimiento que se repite del que viene, si viene de uno. */
  recurringId: z.uuid().nullable(),
});

export const listRecordsResponseSchema = z.object({
  items: z.array(recordViewSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
});

/** POST y PATCH de un movimiento. */
export const recordResponseSchema = z.object({ record: recordViewSchema });

/** Categorías que la persona ya usó, de la más a la menos usada. */
export const recordCategoriesResponseSchema = z.object({
  categories: z.array(z.object({ type: z.enum(RECORD_TYPES), category: z.string() })),
});

/** Totales de un período, en la moneda base. */
export const financeSummaryResponseSchema = z.object({
  period: z.object({ from: z.string(), to: z.string() }),
  currency: z.string(),
  income: money,
  expenses: z.object({ fixed: money, variable: money }),
  saving: z.object({ fromRecords: money, fromContributions: money, total: money }),
  /** Gastos por categoría, de mayor a menor, sin los ahorros. */
  byCategory: z.array(z.object({ category: z.string(), total: money })),
  available: money,
  /** Gastos que se van a anotar solos desde hoy hasta el fin del período. `available` todavía no los descuenta. */
  upcomingExpenses: money,
});

/** Racha: días seguidos en los que la persona anotó algo (un movimiento, un aporte o un gasto evitado). */
export const streakResponseSchema = z.object({
  /** Sigue viva si lo último se anotó ayer: hoy todavía hay tiempo. */
  current: z.number(),
  /** Hoy en la zona horaria pedida. */
  today: z.string(),
  /** Días con algo anotado entre los últimos siete, del más nuevo al más viejo. */
  recentDays: z.array(z.string()),
});

export type Streak = z.infer<typeof streakResponseSchema>;
export type RecordView = z.infer<typeof recordViewSchema>;
export type FinanceSummary = z.infer<typeof financeSummaryResponseSchema>;
