import { z } from "zod";
import { currencyField } from "./auth.types";
import { amountField } from "./common.types";
import { bucketTypeField, category, description, RECORD_TYPES, timeZoneField, typeField } from "./finance.types";
import { recordViewSchema } from "./finance.views";

export const FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

const DAY = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

/** La repetición número `k` (0 = la primera). Un día 31 cae el último día en los meses más cortos, y vuelve al 31 después. */
function occurrence(start: string, frequency: Frequency, k: number): string {
  if (frequency !== "MONTHLY") return iso(Date.parse(start) + k * DAY * (frequency === "WEEKLY" ? 7 : 1));
  const [year = 1970, month = 1, day = 1] = start.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month + k, 0)).getUTCDate();
  return iso(Date.UTC(year, month - 1 + k, Math.min(day, lastDay)));
}

/** La primera repetición posterior a `after`. Se cuenta siempre desde `start`, para no perder el día original. */
export function nextOccurrence(start: string, frequency: Frequency, after: string): string {
  const days = (Date.parse(after) - Date.parse(start)) / DAY;
  let k = Math.max(0, Math.floor(frequency === "DAILY" ? days : frequency === "WEEKLY" ? days / 7 : days / 31));
  while (occurrence(start, frequency, k) <= after) k++;
  return occurrence(start, frequency, k);
}

/** Las repeticiones desde `next` hasta `to`, las dos incluidas. */
export function occurrencesUntil(start: string, frequency: Frequency, next: string, to: string): string[] {
  const found: string[] = [];
  for (let day = next; day <= to; day = nextOccurrence(start, frequency, day)) found.push(day);
  return found;
}

const frequencyField = z.enum(FREQUENCIES, { error: "Frecuencia no soportada" });
/** Un aporte a una meta no se repite solo: acá no entra SAVING. */
const recurringBucketField = bucketTypeField.refine((bucket) => bucket !== "SAVING", "Los ahorros no se pueden repetir");

/** POST /finance/recurring. Si `startDate` es hoy o antes, ese movimiento se anota en el momento. */
export const createRecurringSchema = z.object({
  type: typeField,
  amount: amountField,
  currency: currencyField.optional(),
  category,
  bucketType: recurringBucketField.default("VARIABLE"),
  description: description.optional(),
  frequency: frequencyField,
  startDate: z.iso.date(),
  timeZone: timeZoneField,
});

/** PATCH: cambia los que vienen; los ya anotados no se tocan. */
export const updateRecurringSchema = z
  .object({
    amount: amountField,
    currency: currencyField,
    category,
    bucketType: recurringBucketField,
    description,
    frequency: frequencyField,
    nextDate: z.iso.date(),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, { error: "Debes enviar al menos un campo para actualizar" });

export const recurringViewSchema = z.object({
  id: z.uuid(),
  type: z.enum(RECORD_TYPES),
  bucketType: z.enum(["FIXED", "VARIABLE"]),
  category: z.string(),
  description: z.string().nullable(),
  /** En la moneda en que se cargó: a la base se convierte con la tasa del día en que se anota. */
  amount: z.string(),
  currency: z.string(),
  frequency: z.enum(FREQUENCIES),
  nextDate: z.string(),
});

export const listRecurringResponseSchema = z.object({ items: z.array(recurringViewSchema) });
export const recurringResponseSchema = z.object({ recurring: recurringViewSchema });
export const createRecurringResponseSchema = recurringResponseSchema.extend({ record: recordViewSchema.nullable() });

export type RecurringView = z.infer<typeof recurringViewSchema>;
export type CreateRecurringInput = z.infer<typeof createRecurringSchema>;
export type UpdateRecurringInput = z.infer<typeof updateRecurringSchema>;
