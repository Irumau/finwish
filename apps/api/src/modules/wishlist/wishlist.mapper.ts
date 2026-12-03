import type { SavingsGoal,WishlistContribution } from "@finwish/database";
import { fromCents, toCents } from "../../lib/money";

/** Meta de ahorro tal como la ve el cliente: sin userId. */
export function toPublicSavingsGoal(goal: SavingsGoal) {
  const { userId: _userId, ...rest } = goal; // se descarta userId: el cliente no lo necesita
  return rest;
}

/**
 * Meta de ahorro + su progreso. `savedCents` es la suma de sus aportes, en centavos
 * (el saldo no se guarda en la tabla: se calcula a partir de los aportes).
 */
export function toSavingsGoalWithProgress(goal: SavingsGoal, savedCents: number) {
  const targetCents = toCents(goal.targetAmount);

  return {
    ...toPublicSavingsGoal(goal),
    saved: fromCents(savedCents),
    remaining: fromCents(Math.max(0, targetCents - savedCents)), // nunca negativo
    reached: savedCents >= targetCents,
  };
}

export function toPublicContribution(c: WishlistContribution) {
  const { userId: _userId, ...rest } = c;
  return rest;
}