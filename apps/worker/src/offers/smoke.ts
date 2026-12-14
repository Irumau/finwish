// Chequeo de humo con Redis y PostgreSQL REALES (las pruebas unitarias usan memoria).
// Requiere haber aplicado la migración (tablas offer_searches / product_offers).
// Correr desde la raíz del monorepo:  pnpm --filter @finwish/worker offers:smoke
import "../config/env"; // primero: carga el .env antes de que se lea DATABASE_URL
import { eq } from "drizzle-orm";
import { db, offerSearches } from "@finwish/database";
import { redis } from "../config/redis-client";
import type { SearchProvider } from "../providers/types";
import { SearchBudget } from "./budget";
import { DbSearchCache } from "./db-store";
import { OfferSearchService } from "./offer-search.service";
import { PAID_POLICY } from "./policy";
import { buildCacheKey, buildSearchQuery } from "./query";
import { RedisCounters, RedisLocks, RedisSearchCache } from "./redis-stores";
import { TwoLayerCache } from "./stores";

let ok = 0, bad = 0;
const check = (name: string, cond: boolean, extra = "") => {
  if (cond) { ok++; console.log(`  OK   ${name}`); } else { bad++; console.log(`  FALLA ${name} ${extra}`); }
};

const providerId = `smoke-${Date.now()}`;
const title = "Auriculares Smoke Test XZ-900";
let calls = 0;
const provider: SearchProvider = {
  id: providerId,
  paid: true,
  supports: () => true,
  search: async () => {
    calls++;
    return [
      { storeName: "Tienda Smoke", title: "Auriculares XZ-900", url: `https://smoke.example.com/${providerId}`, price: 99.9, currency: "USD", imageUrl: "https://smoke.example.com/i.jpg" },
    ];
  },
};

const key = buildCacheKey({ provider: providerId, country: "ZZ", query: buildSearchQuery(title) });
const redisKey = `offers:search:${key}`;
const budgetKeys: string[] = [];

try {
  const cache = new TwoLayerCache(new RedisSearchCache(redis), new DbSearchCache());
  const service = new OfferSearchService({ cache, locks: new RedisLocks(redis), timeoutMs: 3000 });
  const budget = new SearchBudget(providerId, new RedisCounters(redis), { limit: 5, window: "month", hourlyLimit: 5, softRatio: 0.8 });
  const slots = [{ provider, policy: PAID_POLICY, budget }];
  const ctx = { title, country: "ZZ", mainPrice: 120, mainCurrency: "USD", recentlyViewed: true };

  const [r1] = await service.search(ctx, slots);
  check("1.ª búsqueda: fresh y llama al proveedor", r1?.source === "fresh" && calls === 1, JSON.stringify(r1));
  check("se guardó en Redis", (await redis.get(redisKey)) !== null);
  const [row] = await db.select().from(offerSearches).where(eq(offerSearches.cacheKey, key));
  check("se guardó en PostgreSQL (status OK)", row?.status === "OK");

  const [r2] = await service.search(ctx, slots);
  check("2.ª búsqueda: sale del caché, sin llamar", r2?.source === "cache" && calls === 1, JSON.stringify(r2));

  await redis.del(redisKey); // simula que Redis se reinició y perdió todo
  const [r3] = await service.search(ctx, slots);
  check("sin Redis, PostgreSQL devuelve las ofertas (sin llamar)", r3?.source === "cache" && r3.offers.length === 1 && calls === 1, JSON.stringify(r3));
  check("y Redis se vuelve a llenar", (await redis.get(redisKey)) !== null);
  check("el precio sobrevive al viaje por la base", r3?.offers[0]?.price === 99.9 && r3.offers[0].currency === "USD");

  // Candado: el segundo intento simultáneo no entra
  const locks = new RedisLocks(redis);
  check("candado: el 1.º lo toma", await locks.acquire(`offers:lock:${key}`, 5000));
  check("candado: el 2.º no", !(await locks.acquire(`offers:lock:${key}`, 5000)));
  await locks.release(`offers:lock:${key}`);
  check("candado: tras liberar se puede volver a tomar", await locks.acquire(`offers:lock:${key}`, 5000));
  await locks.release(`offers:lock:${key}`);

  // Presupuesto real
  const month = new Date().toISOString().slice(0, 7);
  budgetKeys.push(`offers:budget:${providerId}:m:${month}`, `offers:budget:${providerId}:h:${new Date().toISOString().slice(0, 13)}`);
  check("contador mensual en Redis = 1 (solo la búsqueda real)", (await redis.get(budgetKeys[0]!)) === "1", String(await redis.get(budgetKeys[0]!)));
  check("el contador tiene vencimiento (no queda para siempre)", (await redis.ttl(budgetKeys[0]!)) > 0);
} catch (error) {
  bad++;
  console.error("ERROR:", error);
} finally {
  await redis.del(redisKey, ...budgetKeys);
  await db.delete(offerSearches).where(eq(offerSearches.provider, providerId)); // borra también sus ofertas (cascade)
  console.log(`\nResultado: ${ok} OK, ${bad} fallas (datos de prueba eliminados)`);
  redis.disconnect();
  process.exit(bad ? 1 : 0);
}
