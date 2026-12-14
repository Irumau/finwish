import type { Redis } from "ioredis";
import type { CounterStore } from "./budget";
import type { CachedSearch } from "./policy";
import type { LockStore, SearchCacheStore } from "./stores";

const THIRTY_DAYS = 30 * 24 * 3600;

/** Capa RÁPIDA del caché. El TTL de Redis solo limpia basura: la frescura la decide `policy.ts`. */
export class RedisSearchCache implements SearchCacheStore {
  constructor(private readonly redis: Redis) {}

  async get(key: string): Promise<CachedSearch | null> {
    const raw = await this.redis.get(`offers:search:${key}`);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as CachedSearch;
    } catch {
      return null; // valor corrupto: se trata como si no existiera
    }
  }

  async set(key: string, entry: CachedSearch): Promise<void> {
    await this.redis.set(`offers:search:${key}`, JSON.stringify(entry), "EX", THIRTY_DAYS);
  }
}

export class RedisLocks implements LockStore {
  constructor(private readonly redis: Redis) {}

  /** SET NX PX: crea la clave solo si no existe, y caduca sola (no queda trabado si el worker muere). */
  async acquire(key: string, ttlMs: number): Promise<boolean> {
    return (await this.redis.set(key, "1", "PX", ttlMs, "NX")) === "OK";
  }
  async release(key: string): Promise<void> {
    await this.redis.del(key);
  }
}

export class RedisCounters implements CounterStore {
  constructor(private readonly redis: Redis) {}

  async increment(key: string, ttlSeconds: number): Promise<number> {
    const value = await this.redis.incr(key);
    if (value === 1) await this.redis.expire(key, ttlSeconds); // el TTL se fija al crear el contador
    return value;
  }
  async decrement(key: string): Promise<void> {
    await this.redis.decr(key);
  }
}
