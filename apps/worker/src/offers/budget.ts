/** Contador atómico (en producción, Redis INCR). Abstracto para poder probarlo en memoria. */
export interface CounterStore {
  increment(key: string, ttlSeconds: number): Promise<number>;
  decrement(key: string): Promise<void>;
}

export type BudgetConfig = {
  limit: number; // búsquedas permitidas en la ventana
  window: "month" | "forever"; // Serper: créditos de una sola vez ("forever"); SerpApi: por mes
  hourlyLimit: number; // tope por hora del proveedor (SerpApi gratis: 50)
  softRatio: number; // al pasar este % se pausan los REFRESCOS y solo se hacen búsquedas nuevas
};

export type BudgetResult =
  | { ok: true; refund: () => Promise<void> }
  | { ok: false; reason: "exhausted" | "hourly-limit" | "refresh-paused" };

const TEN_YEARS = 10 * 365 * 24 * 3600;

/**
 * Cuota de un proveedor de pago. Se consume ANTES de llamar al proveedor y se devuelve
 * (`refund`) si la llamada falla, porque un proveedor no cobra las búsquedas fallidas.
 */
export class SearchBudget {
  constructor(
    private readonly provider: string,
    private readonly store: CounterStore,
    private readonly config: BudgetConfig,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async tryConsume(kind: "first" | "refresh"): Promise<BudgetResult> {
    const now = this.clock();
    const iso = now.toISOString(); // siempre UTC
    const windowId = this.config.window === "month" ? `m:${iso.slice(0, 7)}` : "all";
    const monthKey = `offers:budget:${this.provider}:${windowId}`;
    const hourKey = `offers:budget:${this.provider}:h:${iso.slice(0, 13)}`;
    const monthTtl = this.config.window === "month" ? 40 * 24 * 3600 : TEN_YEARS;

    const used = await this.store.increment(monthKey, monthTtl);
    if (used > this.config.limit) {
      await this.store.decrement(monthKey);
      return { ok: false, reason: "exhausted" };
    }
    if (kind === "refresh" && used > Math.floor(this.config.limit * this.config.softRatio)) {
      await this.store.decrement(monthKey);
      return { ok: false, reason: "refresh-paused" };
    }

    const hourUsed = await this.store.increment(hourKey, 2 * 3600);
    if (hourUsed > this.config.hourlyLimit) {
      await this.store.decrement(hourKey);
      await this.store.decrement(monthKey);
      return { ok: false, reason: "hourly-limit" };
    }

    return {
      ok: true,
      refund: async () => {
        await this.store.decrement(monthKey);
        await this.store.decrement(hourKey);
      },
    };
  }
}
