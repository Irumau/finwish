

export function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

// 23P01 = exclusion_violation (por ejemplo, dos presupuestos de la misma categoría con períodos que se solapan).
export function isExclusionViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23P01" || e?.cause?.code === "23P01";
}

// 23514 = check_violation (por ejemplo, un presupuesto con period_end anterior a period_start).
export function isCheckViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23514" || e?.cause?.code === "23514";
}
