import { z } from "zod";
import { amountField } from "./common.types";

//mantener sincronizados con los valores de la base de datos (enum)
export const SAVINGS_GOAL_STATUSES = ["ACTIVE", "COMPLETED", "ARCHIVED"] as const;

const nameField = z.string().trim().min(1).max(120);
const targetDateField = z.iso.date();

const savingsGoalBaseSchema = z.object({
  name: nameField,
  targetAmount: amountField,
  targetDate: targetDateField,
  status: z.enum(SAVINGS_GOAL_STATUSES),
});

export const createSavingsGoalSchema = savingsGoalBaseSchema
  .omit({ status: true })
  .extend({ targetDate: targetDateField.optional() });

export const updateSavingsGoalSchema = savingsGoalBaseSchema
  .extend({ targetDate: targetDateField.nullable() })
  .partial()
  .refine((d) => Object.keys(d).length > 0, {
    error: "Debes enviar al menos un campo para actualizar",
  });


export const createContributionSchema = z.object({
  amount: amountField,
  contributionDate: z.iso.datetime({ offset: true }).optional(), // si falta, lo pone la DB (now)
  financialRecordId: z.uuid().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateContributionSchema = z
  .object({
    amount: amountField,
    contributionDate: z.iso.datetime({ offset: true }),
    financialRecordId: z.uuid().nullable(), // null = desvincular del registro
    notes: z.string().trim().max(500).nullable(), // null = borrar la nota
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, {
    error: "Debes enviar al menos un campo para actualizar",
  });

export const contributionParamsSchema = z.object({
  id: z.uuid(),
  contributionId: z.uuid(),
});

export const listContributionsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});



export type CreateSavingsGoalInput = z.infer<typeof createSavingsGoalSchema>;
export type UpdateSavingsGoalInput = z.infer<typeof updateSavingsGoalSchema>;

export type CreateContributionInput = z.infer<typeof createContributionSchema>;
export type UpdateContributionInput = z.infer<typeof updateContributionSchema>;
