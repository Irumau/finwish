import type { FinancialRecord, RecurringRecord } from "@finwish/database";
/** Registro tal como lo ve el cliente: sin userId ni datos internos de la repetición. */
export function toPublicRecord(record: FinancialRecord) {
  const { userId: _userId, occurrenceDate: _occurrence, isAutomatic: _automatic, ...rest } = record;
  return rest;
}

export function toPublicRecurring(recurring: RecurringRecord) {
  const { userId: _userId, startDate: _start, timeZone: _zone, createdAt: _created, ...rest } = recurring;
  return rest;
}
