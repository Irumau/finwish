export const toCents = (value: string | null) => Math.round(Number(value ?? 0) * 100);
export const fromCents = (cents: number) => (cents / 100).toFixed(2);


