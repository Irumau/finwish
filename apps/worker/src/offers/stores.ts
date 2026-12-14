import type { CachedSearch } from "./policy";

/** Dónde se guardan las búsquedas. Hay una rápida (Redis) y una durable (PostgreSQL). */
export interface SearchCacheStore {
  get(key: string): Promise<CachedSearch | null>;
  set(key: string, entry: CachedSearch): Promise<void>;
}

/** Candado para que una misma búsqueda no se haga dos veces a la vez. */
export interface LockStore {
  acquire(key: string, ttlMs: number): Promise<boolean>;
  release(key: string): Promise<void>;
}

/**
 * Caché en dos capas. Lectura: primero Redis; si no está, PostgreSQL y se "recalienta" Redis.
 * Escritura: en las dos. Si Redis se reinicia y pierde todo, no se pierde ninguna búsqueda
 * (que es lo que cuesta cuota): la base la devuelve.
 */
export class TwoLayerCache implements SearchCacheStore {
  constructor(
    private readonly hot: SearchCacheStore,
    private readonly durable: SearchCacheStore,
  ) {}

  async get(key: string): Promise<CachedSearch | null> {
    const fromHot = await this.safeHotGet(key);
    if (fromHot) return fromHot;
    const fromDurable = await this.durable.get(key);
    if (fromDurable) await this.safeHotSet(key, fromDurable);
    return fromDurable;
  }

  async set(key: string, entry: CachedSearch): Promise<void> {
    await this.durable.set(key, entry); // primero lo durable: es lo que no puede perderse
    await this.safeHotSet(key, entry);
  }

  // Redis es solo aceleración: si falla, se sigue con la base en vez de romper la búsqueda.
  private async safeHotGet(key: string) {
    try {
      return await this.hot.get(key);
    } catch {
      return null;
    }
  }
  private async safeHotSet(key: string, entry: CachedSearch) {
    try {
      await this.hot.set(key, entry);
    } catch {
      /* ignorado a propósito */
    }
  }
}

// ---------- Implementaciones en memoria (pruebas y desarrollo) ----------

export class MemorySearchCache implements SearchCacheStore {
  readonly data = new Map<string, CachedSearch>();
  async get(key: string) {
    const v = this.data.get(key);
    return v ? structuredClone(v) : null;
  }
  async set(key: string, entry: CachedSearch) {
    this.data.set(key, structuredClone(entry));
  }
}

export class MemoryLocks implements LockStore {
  private readonly held = new Set<string>();
  async acquire(key: string) {
    if (this.held.has(key)) return false;
    this.held.add(key);
    return true;
  }
  async release(key: string) {
    this.held.delete(key);
  }
}

export class MemoryCounters {
  readonly values = new Map<string, number>();
  async increment(key: string) {
    const n = (this.values.get(key) ?? 0) + 1;
    this.values.set(key, n);
    return n;
  }
  async decrement(key: string) {
    this.values.set(key, (this.values.get(key) ?? 0) - 1);
  }
}
