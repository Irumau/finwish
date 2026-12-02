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

export type CreateSavingsGoalInput = z.infer<typeof createSavingsGoalSchema>;
export type UpdateSavingsGoalInput = z.infer<typeof updateSavingsGoalSchema>;