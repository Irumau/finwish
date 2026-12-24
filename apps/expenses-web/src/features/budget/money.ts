import { formatMoney } from "@finwish/ui";

export const toCents = (amount: string) => Math.round(Number(amount) * 100);

/** Centavos a texto. Desde 100 se redondea para abajo, sin centavos: son guías, no una cuenta. */
export const guideMoney = (cents: number, currency: string) =>
  formatMoney(cents >= 100_00 ? String(Math.floor(cents / 100)) : (cents / 100).toFixed(2), currency);
