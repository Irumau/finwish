import { z } from "zod";
import { amountField } from "./common.types";
import { category, timeZoneField } from "./finance.types";

/**
 * LIGHT: sin presupuesto, solo registros y "Gasto evitado".
 * GUIDED: los ingresos repartidos en necesidades, gustos y ahorro (50/30/20, ajustable).
 * DETAILED: un tope por categoría, que se repite todos los meses.
 */
export const BUDGET_MODES = ["LIGHT", "GUIDED", "DETAILED"] as const;
export const SPENDING_GROUPS = ["NEED", "WANT"] as const;
export type BudgetMode = (typeof BUDGET_MODES)[number];
export type SpendingGroup = (typeof SPENDING_GROUPS)[number];

/** Lo que es necesidad si la persona no dijo otra cosa. Todo lo demás, también lo que ella inventa, arranca como gusto. */
const NEEDS = new Set(["alquiler", "servicios", "supermercado", "transporte", "salud", "educación", "mascotas"]);

const percentField = z.number().int().min(0).max(100);
const groupsField = z
  .record(z.string().min(1).max(50), z.enum(SPENDING_GROUPS))
  .refine((groups) => Object.keys(groups).length <= 200, "Demasiadas categorías");

export const budgetSettingsSchema = z.object({
  mode: z.enum(BUDGET_MODES),
  needsPercent: percentField,
  wantsPercent: percentField,
  /** Solo las categorías que la persona cambió de grupo. */
  groups: groupsField,
});
export type BudgetSettings = z.infer<typeof budgetSettingsSchema>;

export const DEFAULT_BUDGET_SETTINGS: BudgetSettings = { mode: "LIGHT", needsPercent: 50, wantsPercent: 30, groups: {} };

/** PATCH /finance/budget/settings. Los dos porcentajes van juntos: el ahorro es lo que falta para 100. */
export const updateBudgetSettingsSchema = budgetSettingsSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, { error: "Debes enviar al menos un campo para actualizar" })
  .refine((data) => (data.needsPercent === undefined) === (data.wantsPercent === undefined), {
    error: "Los porcentajes se cambian juntos",
    path: ["needsPercent"],
  })
  .refine((data) => (data.needsPercent ?? 0) + (data.wantsPercent ?? 0) <= 100, {
    error: "Necesidades y gustos no pueden sumar más de 100",
    path: ["wantsPercent"],
  });
export type UpdateBudgetSettingsInput = z.infer<typeof updateBudgetSettingsSchema>;

export const groupOf = (name: string, groups: BudgetSettings["groups"]): SpendingGroup =>
  (Object.hasOwn(groups, name) ? groups[name] : undefined) ?? (NEEDS.has(name) ? "NEED" : "WANT");

const toCents = (amount: string) => Math.round(Number(amount) * 100);

type MonthTotals = { income: string; saving: { total: string }; byCategory: { category: string; total: string }[] };

/** Modo Guía: cuánto le toca a cada parte y cuánto lleva, en centavos. */
export function guideProgress(month: MonthTotals, settings: BudgetSettings) {
  const income = toCents(month.income);
  const used = { NEED: 0, WANT: 0 };
  for (const row of month.byCategory) used[groupOf(row.category, settings.groups)] += toCents(row.total);
  const needs = Math.round((income * settings.needsPercent) / 100);
  const wants = Math.round((income * settings.wantsPercent) / 100);
  return {
    needs: { target: needs, used: used.NEED },
    wants: { target: wants, used: used.WANT },
    savings: { target: income - needs - wants, used: toCents(month.saving.total) },
  };
}

/** Lo que falta aportar para completar el ahorro del mes. Solo el modo Guía lo aparta del gasto diario. */
export function savingsToReserve(month: MonthTotals, settings: BudgetSettings): number {
  if (settings.mode !== "GUIDED") return 0;
  const { target, used } = guideProgress(month, settings).savings;
  return Math.max(0, target - used);
}

// ---------------------------------------------------------------- Modo Detallado: topes

/** POST /finance/budgets. Rige desde este mes y se repite hasta que se cambie o se borre. */
export const createBudgetSchema = z.object({
  category,
  limitAmount: amountField,
  rolloverUnused: z.boolean().default(false),
  timeZone: timeZoneField,
});

/** PATCH: desde este mes. Los meses anteriores quedan con el tope que tenían. */
export const updateBudgetSchema = z
  .object({ limitAmount: amountField, rolloverUnused: z.boolean() })
  .partial()
  .refine((data) => Object.keys(data).length > 0, { error: "Debes enviar al menos un campo para actualizar" });

export const budgetTimeZoneSchema = z.object({ timeZone: timeZoneField });

export const budgetViewSchema = z.object({
  id: z.uuid(),
  category: z.string(),
  limitAmount: z.string(),
  rolloverUnused: z.boolean(),
  /** Lo que sobró de los meses anteriores y se suma a este. */
  carried: z.string(),
  spent: z.string(),
});
export const listBudgetsResponseSchema = z.object({ month: z.string(), budgets: z.array(budgetViewSchema) });

export type BudgetView = z.infer<typeof budgetViewSchema>;
export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;

/** Un tope y los meses en que rigió ("YYYY-MM"); `until` null = sigue. Montos en centavos. */
export type CapVersion = { from: string; until: string | null; limit: number; rollover: boolean };

export function nextMonth(month: string): string {
  const [year = 0, number = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
}

/**
 * Lo que se arrastra a `month` de los meses anteriores. Se acumula mientras sobre; pasarse un mes deja cero y no se
 * descuenta del siguiente: los topes son blandos. Un mes sin tope corta el arrastre.
 */
export function carriedInto(month: string, versions: CapVersion[], spentIn: (month: string) => number): number {
  const first = versions.reduce((min, v) => (v.from < min ? v.from : min), month);
  let leftover = 0;
  for (let current = first; ; current = nextMonth(current)) {
    const cap = versions.find((v) => v.from <= current && (v.until === null || v.until >= current));
    const carried = cap?.rollover ? leftover : 0;
    if (current >= month) return carried;
    leftover = cap ? Math.max(0, cap.limit + carried - spentIn(current)) : 0;
  }
}
