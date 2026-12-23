import { z } from "zod";
import { amountField } from "./common.types";
import { currencyField } from "./auth.types";

export const RECORD_TYPES = ["INCOME", "EXPENSE"] as const;
export const BUCKET_TYPES = ["FIXED", "VARIABLE", "SAVING"] as const;



export const typeField = z
  .string()
  .trim()
  .toUpperCase()

  .pipe(
    z.enum(RECORD_TYPES, {
      error: "Tipo no soportado",
    }),
  );



export const bucketTypeField = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(
    z.enum(BUCKET_TYPES, {
      error: "Bucket no soportado",
    }),
  );

export const category = z.string().trim().min(1).max(50).toLowerCase();

export const description = z.string().trim().max(500);

const transactionDate = z.iso.datetime({ offset: true });
const fromField = z.iso.date().optional();
const toField = z.iso.date().optional();

/** Zona horaria IANA de la persona ("America/Argentina/Buenos_Aires"): define dónde empieza y termina cada día. */
export const timeZoneField = z
  .string()
  .max(64)
  .refine((zone) => {
    // Solo nombres: Postgres lee un desfase como "+03:00" con el signo al revés
    if (!/^[A-Za-z]/.test(zone)) return false;
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }, "Zona horaria no válida")
  .default("UTC");

const isValidRange = (d: { from?: string; to?: string }) =>
  !d.from || !d.to || d.from <= d.to;

const invalidRange = {
  message: "'from' no puede ser posterior a 'to'",
  path: ["to"],
};

const recordBaseSchema = z.object({
  type: typeField,
  amount: amountField,
  category: category,
  bucketType: bucketTypeField,
  description: description,
  transactionDate: transactionDate,
  currency: currencyField, // moneda en la que se anotó el monto
});

export const createRecordSchema = recordBaseSchema.extend({
  currency: currencyField.optional(), // si falta: la moneda base del usuario
  bucketType: bucketTypeField.default("VARIABLE"),
  description: description.optional(),
  transactionDate: transactionDate.default(() => new Date().toISOString()),
});

export const updateRecordSchema = recordBaseSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    error: "Debes enviar al menos un campo para actualizar",
  });

export const listRecordsQuerySchema = z
  .object({
    from: fromField,
    to: toField,
    timeZone: timeZoneField,
    type: typeField.optional(),
    category: category.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .refine(isValidRange, invalidRange);

export const summaryQuerySchema = z
  .object({
    from: fromField,
    to: toField,
    timeZone: timeZoneField,
  })
  .refine(isValidRange, invalidRange);

/** GET /finance/streak */
export const streakQuerySchema = z.object({ timeZone: timeZoneField });

const isSoftLimitField = z.boolean();
const rolloverUnusedField = z.boolean();

const budgetBaseSchema = z.object({
  category,
  limitAmount: amountField,
  periodStart: z.iso.date(),
  periodEnd: z.iso.date(),
  isSoftLimit: z.boolean(),
  rolloverUnused: z.boolean(),
});
const isValidPeriod = (d: { periodStart?: string; periodEnd?: string }) =>
  !d.periodStart || !d.periodEnd || d.periodStart <= d.periodEnd;

const invalidPeriod = {
  message: "'periodStart' no puede ser posterior a 'periodEnd'",
  path: ["periodEnd"],
};

export const createBudgetSchema = budgetBaseSchema
  .extend({
    isSoftLimit: isSoftLimitField.default(true),
    rolloverUnused: rolloverUnusedField.default(false),
  })
  .refine(isValidPeriod, invalidPeriod);

export const updateBudgetSchema = budgetBaseSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, {
    error: "Debes enviar al menos un campo para actualizar",
  })
  .refine(isValidPeriod, invalidPeriod);

export const listBudgetsQuerySchema = z.object({
  date: z.iso.date().optional(),
  scope: z.enum(["active", "all"]).default("active"),
});

export type CreateRecordInput = z.infer<typeof createRecordSchema>;
export type UpdateRecordInput = z.infer<typeof updateRecordSchema>;
export type ListRecordsQuery = z.infer<typeof listRecordsQuerySchema>;
export type SummaryQuery = z.infer<typeof summaryQuerySchema>;
export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;
export type ListBudgetsQuery = z.infer<typeof listBudgetsQuerySchema>;