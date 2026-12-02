import { z } from "zod";
export const idParamSchema = z.object({ id: z.uuid() });

export const amountField = z.number().positive().max(9999999999.99).multipleOf(0.01);