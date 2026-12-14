// Pruebas de la lógica de búsqueda de ofertas. No usan red, Redis ni base de datos:
// todo se prueba con almacenes en memoria y proveedores falsos.
// Correr:  pnpm --filter @finwish/worker test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RawOffer, SearchProvider } from "../providers/types";
import { SearchBudget } from "./budget";
import { OfferSearchService, type ProviderSlot, type SearchContext } from "./offer-search.service";
import { decide, FREE_POLICY, PAID_POLICY, type CachedSearch } from "./policy";
import { buildCacheKey, buildSearchQuery, tokenize } from "./query";
import { rankOffers } from "./rank";
import { sanitizeOffers } from "./sanitize";
import { MemoryCounters, MemoryLocks, MemorySearchCache } from "./stores";

const DAY = 24 * 3_600_000;

const offer = (over: Partial<RawOffer> = {}): RawOffer => ({
  storeName: "Tienda A",
  title: "Auriculares Pro",
  url: "https://tienda-a.com/p/1",
  price: 90,
  currency: "USD",
  ...over,
});

/** Proveedor falso que cuenta cuántas veces lo llamaron. */
function fakeProvider(
  id: string,
  opts: {
    paid?: boolean;
    countries?: string[];
    impl?: (signal: AbortSignal) => Promise<unknown>;
  } = {},
) {
  const state = { calls: 0 };
  const provider: SearchProvider = {
    id,
    paid: opts.paid ?? false,
    supports: (country) => !opts.countries || opts.countries.includes(country),
    search: async (_q, signal) => {
      state.calls++;
      return (opts.impl ? await opts.impl(signal) : [offer()]) as RawOffer[];
    },
  };
  return { provider, state };
}

const ctx = (over: Partial<SearchContext> = {}): SearchContext => ({
  title: "Auriculares Bluetooth Pro 2024",
  country: "AR",
  mainPrice: 100,
  mainCurrency: "USD",
  recentlyViewed: true,
  ...over,
});

function setup(clock = { now: 1_000_000_000_000 }) {
  const cache = new MemorySearchCache();
  const service = new OfferSearchService({
    cache,
    locks: new MemoryLocks(),
    now: () => clock.now,
    timeoutMs: 100,
  });
  return { cache, service, clock };
}

// ---------------------------------------------------------------- query
describe("query", () => {
  it("quita tildes, signos y palabras de relleno", () => {
    assert.deepEqual(tokenize("¡Batería NUEVA de Samsung - Envío GRATIS!"), ["bateria", "samsung"]);
  });
  it("limita a 8 palabras sin repetir", () => {
    const q = buildSearchQuery("a1 b2 c3 d4 e5 f6 g7 h8 i9 j10 a1");
    assert.equal(q.split(" ").length, 8);
  });
  it("la clave no depende del orden de las palabras", () => {
    const a = buildCacheKey({ provider: "x", country: "AR", query: "iphone 15 pro" });
    const b = buildCacheKey({ provider: "x", country: "ar", query: "pro iPhone 15" });
    assert.equal(a, b);
  });
  it("la clave cambia con el proveedor, el país o el GTIN", () => {
    const base = { provider: "x", country: "AR", query: "iphone 15" };
    const k = buildCacheKey(base);
    assert.notEqual(k, buildCacheKey({ ...base, provider: "y" }));
    assert.notEqual(k, buildCacheKey({ ...base, country: "CO" }));
    assert.notEqual(k, buildCacheKey({ ...base, gtin: "0194253397052" }));
  });
  it("con GTIN válido, títulos distintos comparten clave", () => {
    const g = "0194253397052";
    const a = buildCacheKey({ provider: "x", country: "AR", query: "iphone 15", gtin: g });
    const b = buildCacheKey({ provider: "x", country: "AR", query: "apple celular", gtin: g });
    assert.equal(a, b);
  });
  it("un GTIN inválido se ignora", () => {
    const a = buildCacheKey({ provider: "x", country: "AR", query: "iphone 15", gtin: "abc" });
    const b = buildCacheKey({ provider: "x", country: "AR", query: "iphone 15" });
    assert.equal(a, b);
  });
});

// ------------------------------------------------------------- sanitize
describe("sanitize", () => {
  it("descarta precios, monedas y URLs inválidas, y duplicados", () => {
    const out = sanitizeOffers([
      offer(),
      offer(), // misma URL
      offer({ url: "javascript:alert(1)" }),
      offer({ url: "https://x.com/2", price: -5 }),
      offer({ url: "https://x.com/3", price: Number.NaN }),
      offer({ url: "https://x.com/4", price: 1e12 }),
      offer({ url: "https://x.com/5", currency: "pesos" }),
      offer({ url: "https://x.com/6", title: "   " }),
      "basura",
      null,
    ]);
    assert.equal(out.length, 1);
  });
  it("normaliza moneda y redondea el precio; no es array -> vacío", () => {
    const [o] = sanitizeOffers([offer({ currency: "usd", price: 10.456 })]);
    assert.equal(o?.currency, "USD");
    assert.equal(o?.price, 10.46);
    assert.deepEqual(sanitizeOffers({ no: "array" }), []);
  });
  it("tope de 20 ofertas", () => {
    const many = Array.from({ length: 50 }, (_, i) => offer({ url: `https://x.com/${i}` }));
    assert.equal(sanitizeOffers(many).length, 20);
  });
});

// --------------------------------------------------------------- policy
describe("policy.decide", () => {
  const now = 1_000_000_000_000;
  const cached = (over: Partial<CachedSearch> = {}): CachedSearch => ({
    provider: "x", country: "AR", query: "q", status: "OK", offers: [offer()],
    searchedAt: now - 5 * DAY, mainPrice: 100, mainCurrency: "USD", ...over,
  });
  const run = (c: CachedSearch | null, over: Partial<Parameters<typeof decide>[0]> = {}) =>
    decide({ cached: c, now, mainPrice: 100, mainCurrency: "USD", recentlyViewed: false, config: PAID_POLICY, ...over });

  it("sin caché -> busca (first)", () => {
    assert.deepEqual(run(null), { action: "refresh", kind: "first", reason: "first-search" });
  });
  it("antes de minAge nunca busca, aunque el precio haya cambiado mucho", () => {
    const d = run(cached({ searchedAt: now - 1 * DAY }), { mainPrice: 200 });
    assert.equal(d.action, "serve");
  });
  it("cambio de precio >= 5 % pasado minAge -> refresca", () => {
    const d = run(cached(), { mainPrice: 106 });
    assert.deepEqual(d, { action: "refresh", kind: "refresh", reason: "price-changed" });
  });
  it("cambio de precio < 5 % -> sirve lo guardado", () => {
    assert.equal(run(cached(), { mainPrice: 103 }).action, "serve");
  });
  it("monedas distintas -> no compara precios", () => {
    assert.equal(run(cached(), { mainPrice: 500, mainCurrency: "ARS" }).action, "serve");
  });
  it("vieja (>14 d) refresca solo si alguien lo mira", () => {
    const old = cached({ searchedAt: now - 20 * DAY });
    assert.equal(run(old, { recentlyViewed: false }).action, "serve");
    assert.deepEqual(run(old, { recentlyViewed: true }), { action: "refresh", kind: "refresh", reason: "stale-viewed" });
  });
  it("EMPTY se recuerda 3 días y luego se reintenta", () => {
    assert.equal(run(cached({ status: "EMPTY", offers: [], searchedAt: now - 1 * DAY })).action, "serve");
    assert.deepEqual(run(cached({ status: "EMPTY", offers: [], searchedAt: now - 4 * DAY })), {
      action: "refresh", kind: "first", reason: "empty-expired",
    });
  });
  it("ERROR espera su enfriamiento antes de reintentar", () => {
    assert.equal(run(cached({ status: "ERROR", searchedAt: now - 60_000 })).action, "serve");
    assert.equal(run(cached({ status: "ERROR", searchedAt: now - 2 * 3_600_000 })).action, "refresh");
  });
  it("la política gratuita refresca antes que la de pago", () => {
    const c = cached({ searchedAt: now - 1 * DAY });
    assert.equal(run(c, { config: FREE_POLICY, mainPrice: 120 }).action, "refresh");
    assert.equal(run(c, { config: PAID_POLICY, mainPrice: 120 }).action, "serve");
  });
});

// --------------------------------------------------------------- budget
describe("budget", () => {
  const mk = (over = {}, date = new Date("2026-12-14T15:30:00Z")) => {
    const counters = new MemoryCounters();
    const budget = new SearchBudget("p", counters, { limit: 10, window: "month", hourlyLimit: 5, softRatio: 0.8, ...over }, () => date);
    return { counters, budget };
  };

  it("permite hasta el límite y luego se agota, sin pasarse del contador", async () => {
    const { budget, counters } = mk({ hourlyLimit: 100 });
    for (let i = 0; i < 10; i++) assert.equal((await budget.tryConsume("first")).ok, true);
    const r = await budget.tryConsume("first");
    assert.deepEqual(r.ok ? null : r.reason, "exhausted");
    assert.equal(counters.values.get("offers:budget:p:m:2026-12"), 10);
  });
  it("pasado el 80 % se pausan los refrescos pero no las búsquedas nuevas", async () => {
    const { budget } = mk({ hourlyLimit: 100 });
    for (let i = 0; i < 8; i++) await budget.tryConsume("first");
    const refresh = await budget.tryConsume("refresh");
    assert.equal(refresh.ok ? null : refresh.reason, "refresh-paused");
    assert.equal((await budget.tryConsume("first")).ok, true);
  });
  it("tope por hora, y no consume cuota mensual al rechazar", async () => {
    const { budget, counters } = mk({ hourlyLimit: 2 });
    await budget.tryConsume("first");
    await budget.tryConsume("first");
    const r = await budget.tryConsume("first");
    assert.equal(r.ok ? null : r.reason, "hourly-limit");
    assert.equal(counters.values.get("offers:budget:p:m:2026-12"), 2);
  });
  it("refund devuelve la cuota", async () => {
    const { budget, counters } = mk();
    const r = await budget.tryConsume("first");
    assert.ok(r.ok);
    await r.refund();
    assert.equal(counters.values.get("offers:budget:p:m:2026-12"), 0);
  });
  it("ventana 'forever' no se reinicia con el mes", async () => {
    const { budget, counters } = mk({ window: "forever" });
    await budget.tryConsume("first");
    assert.equal(counters.values.get("offers:budget:p:all"), 1);
  });
});

// -------------------------------------------------------------- service
describe("OfferSearchService", () => {
  it("1.ª búsqueda llama al proveedor; la 2.ª sale del caché sin llamarlo", async () => {
    const { service } = setup();
    const { provider, state } = fakeProvider("free1");
    const slots: ProviderSlot[] = [{ provider, policy: FREE_POLICY }];

    const [r1] = await service.search(ctx(), slots);
    assert.equal(r1?.source, "fresh");
    assert.equal(r1?.offers.length, 1);

    const [r2] = await service.search(ctx(), slots);
    assert.equal(r2?.source, "cache");
    assert.equal(r2?.offers.length, 1);
    assert.equal(state.calls, 1);
  });

  it("dos usuarios (mismo producto y país) comparten una sola búsqueda", async () => {
    const { service } = setup();
    const { provider, state } = fakeProvider("free1");
    const slots: ProviderSlot[] = [{ provider, policy: FREE_POLICY }];
    await service.search(ctx({ title: "Auriculares Bluetooth Pro 2024" }), slots);
    await service.search(ctx({ title: "Pro auriculares BLUETOOTH 2024 (envío gratis)" }), slots);
    assert.equal(state.calls, 1);
  });

  it("omite proveedores que no soportan el país", async () => {
    const { service } = setup();
    const ml = fakeProvider("ml", { countries: ["AR", "CO"] });
    const out = await service.search(ctx({ country: "ES" }), [{ provider: ml.provider, policy: FREE_POLICY }]);
    assert.equal(out.length, 0);
    assert.equal(ml.state.calls, 0);
  });

  it("cambio de precio del original -> refresca pasado minAge", async () => {
    const { service, clock } = setup();
    const { provider, state } = fakeProvider("paid1", { paid: true });
    const slots: ProviderSlot[] = [{ provider, policy: PAID_POLICY }];
    await service.search(ctx({ mainPrice: 100 }), slots);
    clock.now += 3 * DAY;
    await service.search(ctx({ mainPrice: 101 }), slots); // cambio de 1 %: no
    assert.equal(state.calls, 1);
    await service.search(ctx({ mainPrice: 120 }), slots); // cambio de 20 %: sí
    assert.equal(state.calls, 2);
  });

  it("presupuesto agotado -> no llama al proveedor y sirve lo viejo", async () => {
    const { service, clock } = setup();
    const { provider, state } = fakeProvider("paid1", { paid: true });
    const budget = new SearchBudget("paid1", new MemoryCounters(), { limit: 1, window: "month", hourlyLimit: 10, softRatio: 1 });
    const slots: ProviderSlot[] = [{ provider, policy: PAID_POLICY, budget }];

    await service.search(ctx(), slots); // gasta la única búsqueda
    clock.now += 20 * DAY;
    const [r] = await service.search(ctx({ mainPrice: 200 }), slots);
    assert.equal(r?.source, "stale");
    assert.equal(r?.reason, "budget-exhausted");
    assert.equal(r?.offers.length, 1); // las ofertas viejas siguen disponibles
    assert.equal(state.calls, 1);
  });

  it("no gasta presupuesto si el caché alcanza", async () => {
    const { service } = setup();
    const { provider } = fakeProvider("paid1", { paid: true });
    const counters = new MemoryCounters();
    const budget = new SearchBudget("paid1", counters, { limit: 5, window: "month", hourlyLimit: 10, softRatio: 1 });
    const slots: ProviderSlot[] = [{ provider, policy: PAID_POLICY, budget }];
    for (let i = 0; i < 4; i++) await service.search(ctx(), slots);
    const total = [...counters.values.entries()].find(([k]) => k.includes(":m:"))?.[1];
    assert.equal(total, 1);
  });

  it("dos búsquedas simultáneas de lo mismo -> el proveedor se llama una vez", async () => {
    const { service } = setup();
    const { provider, state } = fakeProvider("paid1", {
      paid: true,
      impl: () => new Promise((r) => setTimeout(() => r([offer()]), 30)),
    });
    const slots: ProviderSlot[] = [{ provider, policy: PAID_POLICY }];
    const [a, b] = await Promise.all([service.search(ctx(), slots), service.search(ctx(), slots)]);
    assert.equal(state.calls, 1);
    const reasons = [a?.[0]?.reason, b?.[0]?.reason];
    assert.ok(reasons.includes("in-flight"), String(reasons));
  });

  it("error del proveedor: devuelve la cuota, conserva lo viejo y respeta el enfriamiento", async () => {
    const { service, clock } = setup();
    let fail = false;
    const { provider, state } = fakeProvider("paid1", {
      paid: true,
      impl: async () => {
        if (fail) throw new Error("HTTP 500");
        return [offer()];
      },
    });
    const counters = new MemoryCounters();
    const budget = new SearchBudget("paid1", counters, { limit: 100, window: "month", hourlyLimit: 100, softRatio: 1 });
    const slots: ProviderSlot[] = [{ provider, policy: PAID_POLICY, budget }];

    await service.search(ctx(), slots); // OK, consume 1
    clock.now += 3 * DAY;
    fail = true;
    const [r] = await service.search(ctx({ mainPrice: 150 }), slots);
    assert.equal(r?.source, "stale");
    assert.match(r?.reason ?? "", /provider-error: HTTP 500/);
    assert.equal(r?.offers.length, 1); // lo viejo se conserva
    assert.equal([...counters.values.entries()].find(([k]) => k.includes(":m:"))?.[1], 1); // devuelta

    const callsBefore = state.calls;
    await service.search(ctx({ mainPrice: 150 }), slots); // dentro del enfriamiento
    assert.equal(state.calls, callsBefore);
  });

  it("timeout: un proveedor colgado no bloquea y cuenta como error", async () => {
    const { service } = setup();
    const { provider } = fakeProvider("slow", { impl: () => new Promise(() => {}) }); // nunca responde
    const t0 = Date.now();
    const [r] = await service.search(ctx(), [{ provider, policy: FREE_POLICY }]);
    assert.ok(Date.now() - t0 < 1000);
    assert.match(r?.reason ?? "", /timeout/);
    assert.equal(r?.source, "none");
  });

  it("un proveedor caído no afecta a los demás", async () => {
    const { service } = setup();
    const bad = fakeProvider("bad", { impl: async () => { throw new Error("boom"); } });
    const good = fakeProvider("good");
    const out = await service.search(ctx(), [
      { provider: bad.provider, policy: FREE_POLICY },
      { provider: good.provider, policy: FREE_POLICY },
    ]);
    assert.equal(out.find((r) => r.providerId === "good")?.offers.length, 1);
    assert.equal(out.find((r) => r.providerId === "bad")?.offers.length, 0);
  });

  it("sin resultados: se guarda como EMPTY y no se repite la búsqueda", async () => {
    const { service, cache } = setup();
    const { provider, state } = fakeProvider("p", { impl: async () => [] });
    const slots: ProviderSlot[] = [{ provider, policy: PAID_POLICY }];
    await service.search(ctx(), slots);
    await service.search(ctx(), slots);
    assert.equal(state.calls, 1);
    assert.equal([...cache.data.values()][0]?.status, "EMPTY");
  });

  it("sanea la respuesta del proveedor antes de guardar", async () => {
    const { service, cache } = setup();
    const { provider } = fakeProvider("p", {
      impl: async () => [offer(), { price: "gratis", url: "ftp://x" }, offer({ url: "https://x.com/z", price: -1 })],
    });
    const [r] = await service.search(ctx(), [{ provider, policy: FREE_POLICY }]);
    assert.equal(r?.offers.length, 1);
    assert.equal([...cache.data.values()][0]?.offers.length, 1);
  });

  it("título sin palabras útiles -> no busca", async () => {
    const { service } = setup();
    const { provider, state } = fakeProvider("p");
    const [r] = await service.search(ctx({ title: "de la y el" }), [{ provider, policy: FREE_POLICY }]);
    assert.equal(r?.reason, "empty-query");
    assert.equal(state.calls, 0);
  });
});

// ---------------------------------------------------------------- chain
describe("cadena de respaldo", () => {
  const boom = async () => { throw new Error("HTTP 500"); };
  const chainSlots = (primary: ReturnType<typeof fakeProvider>, backup: ReturnType<typeof fakeProvider>, extra: Partial<ProviderSlot> = {}): ProviderSlot[] => [
    { provider: primary.provider, policy: PAID_POLICY, chain: "global", ...extra },
    { provider: backup.provider, policy: PAID_POLICY, chain: "global" },
  ];

  it("si el primero responde, el respaldo ni se toca", async () => {
    const { service } = setup();
    const a = fakeProvider("a", { paid: true });
    const b = fakeProvider("b", { paid: true });
    await service.search(ctx(), chainSlots(a, b));
    assert.equal(a.state.calls, 1);
    assert.equal(b.state.calls, 0);
  });

  it("si el primero falla y no hay nada guardado, usa el respaldo", async () => {
    const { service } = setup();
    const a = fakeProvider("a", { paid: true, impl: boom });
    const b = fakeProvider("b", { paid: true });
    const out = await service.search(ctx(), chainSlots(a, b));
    assert.equal(b.state.calls, 1);
    assert.equal(out.flatMap((r) => r.offers).length, 1);
  });

  it("si el primero no tiene presupuesto, el respaldo responde sin gastar la cuota del primero", async () => {
    const { service } = setup();
    const a = fakeProvider("a", { paid: true });
    const b = fakeProvider("b", { paid: true });
    const empty = new SearchBudget("a", new MemoryCounters(), { limit: 0, window: "month", hourlyLimit: 1, softRatio: 1 });
    await service.search(ctx(), chainSlots(a, b, { budget: empty }));
    assert.equal(a.state.calls, 0);
    assert.equal(b.state.calls, 1);
  });

  it("'sin resultados' del primero NO activa el respaldo (ni hoy ni después)", async () => {
    const { service } = setup();
    const a = fakeProvider("a", { paid: true, impl: async () => [] });
    const b = fakeProvider("b", { paid: true });
    await service.search(ctx(), chainSlots(a, b));
    await service.search(ctx(), chainSlots(a, b));
    assert.equal(a.state.calls, 1);
    assert.equal(b.state.calls, 0);
  });

  it("con ofertas viejas disponibles no se gasta el respaldo", async () => {
    const { service, clock } = setup();
    const a = fakeProvider("a", { paid: true });
    const b = fakeProvider("b", { paid: true });
    const budget = new SearchBudget("a", new MemoryCounters(), { limit: 1, window: "month", hourlyLimit: 10, softRatio: 1 });
    await service.search(ctx(), chainSlots(a, b, { budget })); // gasta la única búsqueda de a
    clock.now += 20 * DAY;
    const out = await service.search(ctx({ mainPrice: 300 }), chainSlots(a, b, { budget }));
    assert.equal(out[0]?.source, "stale");
    assert.equal(b.state.calls, 0);
  });

  it("tras usar el respaldo, las siguientes búsquedas salen del caché sin llamar a nadie", async () => {
    const { service } = setup();
    const a = fakeProvider("a", { paid: true, impl: boom });
    const b = fakeProvider("b", { paid: true });
    await service.search(ctx(), chainSlots(a, b));
    const out = await service.search(ctx(), chainSlots(a, b)); // a está en enfriamiento tras su error
    assert.equal(a.state.calls, 1);
    assert.equal(b.state.calls, 1);
    assert.equal(out.flatMap((r) => r.offers).length, 1);
  });

  it("si otra tarea ya busca lo mismo (in-flight), no se gasta el respaldo", async () => {
    const { service } = setup();
    const a = fakeProvider("a", { paid: true, impl: () => new Promise((r) => setTimeout(() => r([offer()]), 30)) });
    const b = fakeProvider("b", { paid: true });
    await Promise.all([service.search(ctx(), chainSlots(a, b)), service.search(ctx(), chainSlots(a, b))]);
    assert.equal(a.state.calls, 1);
    assert.equal(b.state.calls, 0);
  });

  it("si el primero no soporta el país, empieza por el siguiente", async () => {
    const { service } = setup();
    const a = fakeProvider("a", { paid: true, countries: ["US"] });
    const b = fakeProvider("b", { paid: true });
    await service.search(ctx({ country: "AR" }), chainSlots(a, b));
    assert.equal(a.state.calls, 0);
    assert.equal(b.state.calls, 1);
  });

  it("un proveedor suelto (ej. Mercado Libre) corre siempre, en paralelo con la cadena", async () => {
    const { service } = setup();
    const ml = fakeProvider("ml");
    const a = fakeProvider("a", { paid: true });
    const b = fakeProvider("b", { paid: true });
    const out = await service.search(ctx(), [{ provider: ml.provider, policy: FREE_POLICY }, ...chainSlots(a, b)]);
    assert.equal(ml.state.calls, 1);
    assert.equal(a.state.calls, 1);
    assert.equal(b.state.calls, 0);
    assert.deepEqual(out.map((r) => r.providerId).sort(), ["a", "ml"]);
  });

  it("si toda la cadena falla, devuelve vacío sin romper al proveedor suelto", async () => {
    const { service } = setup();
    const ml = fakeProvider("ml");
    const a = fakeProvider("a", { paid: true, impl: boom });
    const b = fakeProvider("b", { paid: true, impl: boom });
    const out = await service.search(ctx(), [{ provider: ml.provider, policy: FREE_POLICY }, ...chainSlots(a, b)]);
    assert.equal(out.find((r) => r.providerId === "ml")?.offers.length, 1);
    assert.equal(out.filter((r) => r.providerId !== "ml").every((r) => r.offers.length === 0), true);
  });
});

// ----------------------------------------------------------------- rank
describe("rankOffers", () => {
  const convert = (amount: number, from: string, to: string) => (from === "ARS" && to === "USD" ? amount / 1000 : null);
  const withProv = (o: RawOffer) => ({ ...o, providerId: "p" });
  const main = { price: 100, currency: "USD", url: "https://www.tienda-main.com/p/1" };

  it("ordena de más barata a más cara y calcula el % de diferencia", () => {
    const r = rankOffers(
      [offer({ url: "https://a.com/1", price: 95 }), offer({ url: "https://b.com/1", price: 80 })].map(withProv),
      main, convert,
    );
    assert.deepEqual(r.map((o) => o.price), [80, 95]);
    assert.equal(Math.round((r[0]?.diffPct ?? 0) * 100), -20);
  });
  it("descarta variaciones mayores a ±40 %", () => {
    const r = rankOffers(
      [offer({ url: "https://a.com/1", price: 30 }), offer({ url: "https://b.com/1", price: 150 }), offer({ url: "https://c.com/1", price: 60 })].map(withProv),
      main, convert,
    );
    assert.deepEqual(r.map((o) => o.price), [60]);
  });
  it("convierte otras monedas y descarta las que no se pueden convertir", () => {
    const r = rankOffers(
      [offer({ url: "https://a.com/1", price: 90_000, currency: "ARS" }), offer({ url: "https://b.com/1", price: 50, currency: "JPY" })].map(withProv),
      main, convert,
    );
    assert.equal(r.length, 1);
    assert.equal(r[0]?.priceInMainCurrency, 90);
  });
  it("descarta ofertas de la misma tienda que el producto original", () => {
    const r = rankOffers([offer({ url: "https://tienda-main.com/p/9", price: 90 })].map(withProv), main, convert);
    assert.equal(r.length, 0);
  });

  it("descarta la misma tienda aunque el enlace apunte a Google (se compara el nombre-dominio)", () => {
    const main2 = { price: 100, currency: "ARS", url: "https://articulo.mercadolibre.com.ar/MLA-1" };
    const r = rankOffers(
      [
        offer({ url: "https://www.google.com/search?ibp=oshop&q=x", storeName: "mercadolibre.com.ar", price: 90, currency: "ARS" }),
        offer({ url: "https://www.google.com/search?ibp=oshop&q=y", storeName: "otra-tienda.com.ar", price: 95, currency: "ARS" }),
      ].map(withProv),
      main2,
      convert,
    );
    assert.deepEqual(r.map((o) => o.storeName), ["otra-tienda.com.ar"]);
  });
});
