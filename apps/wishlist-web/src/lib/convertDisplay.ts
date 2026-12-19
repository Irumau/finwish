/**
 * Conversión SOLO PARA MOSTRAR. Las tasas son cuántas unidades de cada moneda valen 1 USD,
 * así que de `from` a `to` la tasa es rates[to] / rates[from]. No se usa para guardar ni calcular nada:
 * lo que se persiste sigue en la moneda base y lo convierte el API.
 */
export function convertForDisplay(
  amount: string,
  from: string,
  to: string,
  rates: Record<string, number>,
): string | null {
  if (from === to) return amount;
  const value = Number(amount);
  const rateFrom = from === "USD" ? 1 : rates[from];
  const rateTo = to === "USD" ? 1 : rates[to];
  if (Number.isNaN(value) || !rateFrom || !rateTo) return null;
  return (Math.round(value * (rateTo / rateFrom) * 100) / 100).toFixed(2);
}
