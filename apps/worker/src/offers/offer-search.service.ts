import type { RawOffer, SearchProvider } from "../providers/types";
import type { SearchBudget } from "./budget";
import { decide, type CachedSearch, type PolicyConfig } from "./policy";
import { buildCacheKey, buildSearchQuery, isValidGtin } from "./query";
import { sanitizeOffers } from "./sanitize";
import type { LockStore, SearchCacheStore } from "./stores";

/** Un proveedor junto con su política de refresco y (si es de pago) su presupuesto. */
export type ProviderSlot = {
  provider: SearchProvider;
  policy: PolicyConfig;
  budget?: SearchBudget;
};

export type SearchContext = {
  title: string; // título del producto original (de él sale la consulta)
  gtin?: string;
  country: string;
  mainPrice: number | null;
  mainCurrency: string | null;
  recentlyViewed: boolean;
};

export type ProviderResult = {
  providerId: string;
  /** cache = datos guardados vigentes · fresh = recién buscado · stale = datos viejos por no poder buscar */
  source: "cache" | "fresh" | "stale" | "none";
  reason: string;
  offers: RawOffer[];
};

type Deps = {
  cache: SearchCacheStore;
  locks: LockStore;
  now?: () => number;
  timeoutMs?: number; // tope por proveedor
};

export class OfferSearchService {
  private readonly now: () => number;
  private readonly timeoutMs: number;

  constructor(private readonly deps: Deps) {
    this.now = deps.now ?? Date.now;
    this.timeoutMs = deps.timeoutMs ?? 8000;
  }

  /** Consulta todos los proveedores en PARALELO; uno lento o caído no bloquea a los demás. */
  async search(ctx: SearchContext, slots: ProviderSlot[]): Promise<ProviderResult[]> {
    const country = ctx.country.toUpperCase();
    const applicable = slots.filter((s) => s.provider.supports(country));
    return Promise.all(applicable.map((slot) => this.searchOne({ ...ctx, country }, slot)));
  }

  private async searchOne(ctx: SearchContext, slot: ProviderSlot): Promise<ProviderResult> {
    const { provider, policy, budget } = slot;
    const query = buildSearchQuery(ctx.title);
    const gtin = isValidGtin(ctx.gtin) ? ctx.gtin : undefined;
    const key = buildCacheKey({ provider: provider.id, country: ctx.country, query, gtin });

    const cached = await this.deps.cache.get(key);
    const decision = decide({
      cached,
      now: this.now(),
      mainPrice: ctx.mainPrice,
      mainCurrency: ctx.mainCurrency,
      recentlyViewed: ctx.recentlyViewed,
      config: policy,
    });

    if (decision.action === "serve") {
      return { providerId: provider.id, source: "cache", reason: decision.reason, offers: cached?.offers ?? [] };
    }

    // Desde aquí hay que buscar. Si no se puede, se devuelve lo guardado aunque esté viejo.
    const fallback = (reason: string): ProviderResult => ({
      providerId: provider.id,
      source: cached ? "stale" : "none",
      reason,
      offers: cached?.offers ?? [],
    });

    if (query.length === 0) return fallback("empty-query");

    // 1) Candado primero: así, si otra tarea ya está buscando lo mismo, no se gasta cuota.
    const lockKey = `offers:lock:${key}`;
    if (!(await this.deps.locks.acquire(lockKey, this.timeoutMs + 5000))) {
      return fallback("in-flight");
    }

    try {
      // 2) Presupuesto (solo proveedores de pago).
      let refund: (() => Promise<void>) | undefined;
      if (budget) {
        const spent = await budget.tryConsume(decision.kind);
        if (!spent.ok) return fallback(`budget-${spent.reason}`);
        refund = spent.refund;
      }

      // 3) Llamada real, con tope de tiempo.
      try {
        const offers = sanitizeOffers(await this.callWithTimeout(provider, { query, country: ctx.country, gtin }));
        const entry: CachedSearch = {
          provider: provider.id,
          country: ctx.country,
          query,
          status: offers.length > 0 ? "OK" : "EMPTY",
          offers,
          searchedAt: this.now(),
          mainPrice: ctx.mainPrice,
          mainCurrency: ctx.mainCurrency,
        };
        await this.deps.cache.set(key, entry);
        return { providerId: provider.id, source: "fresh", reason: decision.reason, offers };
      } catch (error) {
        await refund?.(); // una búsqueda fallida no debe consumir cuota
        // Se registra el error (para no reintentar en bucle) pero se CONSERVAN las ofertas viejas.
        await this.deps.cache.set(key, {
          provider: provider.id,
          country: ctx.country,
          query,
          status: "ERROR",
          offers: cached?.offers ?? [],
          searchedAt: this.now(),
          mainPrice: cached?.mainPrice ?? ctx.mainPrice,
          mainCurrency: cached?.mainCurrency ?? ctx.mainCurrency,
        });
        const message = error instanceof Error ? error.message : String(error);
        return fallback(`provider-error: ${message}`);
      }
    } finally {
      await this.deps.locks.release(lockKey);
    }
  }

  private async callWithTimeout(
    provider: SearchProvider,
    query: { query: string; country: string; gtin?: string },
  ): Promise<RawOffer[]> {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`timeout tras ${this.timeoutMs} ms`));
      }, this.timeoutMs);
    });
    try {
      // race: aunque el proveedor ignore la señal, no esperamos más del tope
      return await Promise.race([provider.search(query, controller.signal), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
