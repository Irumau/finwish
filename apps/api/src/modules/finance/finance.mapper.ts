import type { Budget, FinancialRecord, RecurringRecord } from "@finwish/database";
import { fromCents, toCents } from "../../lib/money";
export function toPublicBudget(budget: Budget) {
  const { userId: _userId, ...rest } = budget; // se descarta userId: el cliente no lo necesita
  return rest;
}

export function toBudgetWithProgress(budget: Budget, spentCents: number) {
  const limitCents = toCents(budget.limitAmount);

  return {
    ...toPublicBudget(budget), // sin userId
    spent: fromCents(spentCents),
    remaining: fromCents(limitCents - spentCents), // puede ser negativo
    exceeded: spentCents > limitCents,
  };
}

/** Registro tal como lo ve el cliente: sin userId ni datos internos de la repetición. */
export function toPublicRecord(record: FinancialRecord) {
  const { userId: _userId, occurrenceDate: _occurrence, isAutomatic: _automatic, ...rest } = record;
  return rest;
}

export function toPublicRecurring(recurring: RecurringRecord) {
  const { userId: _userId, startDate: _start, timeZone: _zone, createdAt: _created, ...rest } = recurring;
  return rest;
}
