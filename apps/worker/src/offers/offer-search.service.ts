import type { RawOffer, SearchProvider } from "../providers/types";
import type { SearchBudget } from "./budget";
import { decide, type CachedSearch, type PolicyConfig } from "./policy";
import { buildCacheKey, buildSearchQuery, isValidGtin } from "./query";
import { sanitizeOffers } from "./sanitize";
import type { LockStore, SearchCacheStore } from "./stores";

/**
 * Un proveedor junto con su política de refresco y (si es de pago) su presupuesto.
 *
 * `chain`: los proveedores con el MISMO nombre de cadena van en orden de respaldo: se prueba
 * el primero y solo se pasa al siguiente si el anterior no pudo dar ninguna respuesta. Sirve
 * para los de pago, así no se gasta cuota de dos proveedores por la misma búsqueda.
 * Sin `chain`, el proveedor se consulta siempre y en paralelo (ej. Mercado Libre, gratuito).
 */
export type ProviderSlot = {
  provider: SearchProvider;
  policy: PolicyConfig;
  budget?: SearchBudget;
  chain?: string;
};

export type SearchContext = {
  title: string; // título del producto original (de él sale la consulta)
  model?: string; // código de modelo del fabricante, si la tienda lo publica
  gtin?: string; // si viene, se busca por el código y no por el título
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

  /**
   * Los proveedores sueltos y cada cadena corren en PARALELO entre sí; dentro de una cadena
   * se va en orden. Uno lento o caído no bloquea a los demás.
   */
  async search(ctx: SearchContext, slots: ProviderSlot[]): Promise<ProviderResult[]> {
    const country = ctx.country.toUpperCase();
    const context = { ...ctx, country };
    const applicable = slots.filter((s) => s.provider.supports(country));

    const solos: ProviderSlot[] = [];
    const chains = new Map<string, ProviderSlot[]>();
    for (const slot of applicable) {
      if (!slot.chain) solos.push(slot);
      else chains.set(slot.chain, [...(chains.get(slot.chain) ?? []), slot]);
    }

    const tasks: Promise<ProviderResult[]>[] = [
      ...solos.map(async (slot) => [await this.searchOne(context, slot)]),
      ...[...chains.values()].map((chain) => this.runChain(context, chain)),
    ];
    return (await Promise.all(tasks)).flat();
  }

  /** Prueba los proveedores de la cadena en orden; se detiene en el primero que dé respuesta. */
  private async runChain(ctx: SearchContext, chain: ProviderSlot[]): Promise<ProviderResult[]> {
    const results: ProviderResult[] = [];
    for (const slot of chain) {
      const result = await this.searchOne(ctx, slot);
      results.push(result);
      if (!needsFallback(result)) break;
    }
    return results;
  }

  private async searchOne(ctx: SearchContext, slot: ProviderSlot): Promise<ProviderResult> {
    const { provider, policy, budget } = slot;
    const query = buildSearchQuery(ctx.title, ctx.model);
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
      // Un ERROR guardado no es una respuesta: se marca como "stale" (si quedan ofertas viejas)
      // o "none", para que una cadena pueda pasar al respaldo sin gastar la cuota del primero.
      const wasError = cached?.status === "ERROR";
      const offers = cached?.offers ?? [];
      return {
        providerId: provider.id,
        source: wasError ? (offers.length > 0 ? "stale" : "none") : "cache",
        reason: decision.reason,
        offers,
      };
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

/**
 * ¿Hay que probar el siguiente proveedor de la cadena? Solo si este NO pudo responder y no hay
 * nada que mostrar. NO se pasa al respaldo cuando:
 *  - respondió "sin resultados" (otro buscador de Google diría lo mismo: sería gastar cuota en balde);
 *  - quedan ofertas viejas para mostrar (mejor eso que gastar la cuota del respaldo);
 *  - otra tarea ya está buscando lo mismo, o la consulta quedó vacía.
 */
function needsFallback(result: ProviderResult): boolean {
  return result.source === "none" && result.reason !== "in-flight" && result.reason !== "empty-query";
}
