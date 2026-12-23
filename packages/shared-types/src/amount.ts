/**
 * Lo que la persona escribió en un campo de monto → número (NaN si no se entiende). Acepta "1.250,50", "1250,50",
 * "1250.5" y "250.000": sin coma, los puntos cada tres cifras son de miles, porque ningún monto lleva tres decimales.
 */
export function parseAmount(raw: string): number {
  const text = raw.replace(/\s/g, "");
  if (text === "") return NaN;
  const thousands = text.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(text);
  return Number(thousands ? text.replace(/\./g, "").replace(",", ".") : text);
}
