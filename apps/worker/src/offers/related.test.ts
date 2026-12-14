import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RawOffer, SearchProvider } from "../providers/types";
import { loadRates, makeConvert } from "./fx";
import { OfferSearchService } from "./offer-search.service";
import { PAID_POLICY } from "./policy";
import { computeRelatedOffers } from "./related";
import { MemoryLocks, MemorySearchCache } from "./stores";

const kv = (data: Record<string, string>) => ({ get: async (k: string) => data[k] ?? null });

describe("fx: tasas desde Redis", () => {
  it("usa la copia fresca y agrega USD=1", async () => {
    const r = await loadRates(kv({ "fx:usd": JSON.stringify({ rates: { ARS: 1000, COP: 4000 } }) }));
    assert.deepEqual(r, { USD: 1, ARS: 1000, COP: 4000 });
  });
  it("si la fresca no existe, usa la de respaldo", async () => {
    const r = await loadRates(kv({ "fx:usd:last": JSON.stringify({ rates: { ARS: 900 } }) }));
    assert.equal(r?.ARS, 900);
  });
  it("ignora JSON dañado y tasas inválidas; sin nada válido devuelve null", async () => {
    assert.equal(await loadRates(kv({ "fx:usd": "{no es json" })), null);
    assert.equal(await loadRates(kv({ "fx:usd": JSON.stringify({ rates: { ARS: -1, COP: "x" } }) })), null);
    assert.equal(await loadRates(kv({})), null);
  });
  it("convierte pasando por USD, misma moneda sin tasas, y null si falta una moneda", () => {
    const c = makeConvert({ USD: 1, ARS: 1000, COP: 4000 });
    assert.equal(c(5000, "COP", "ARS"), 1250);
    assert.equal(c(10, "USD", "ARS"), 10000);
    assert.equal(c(10, "EUR", "ARS"), null);
    assert.equal(makeConvert(null)(10, "ARS", "ARS"), 10);
    assert.equal(makeConvert(null)(10, "ARS", "USD"), null);
  });
});

describe("computeRelatedOffers", () => {
  const product = { title: "Auriculares Logitech Zone 985", url: "https://articulo.mercadolibre.com.ar/MLA-1", price: 100000, currency: "ARS" };
  const o = (storeName: string, price: number, currency = "ARS", id = storeName + price): RawOffer => ({
    storeName,
    title: `Auriculares Logitech Zone 985 ${id}`,
    url: `https://www.google.com/search?ibp=oshop&q=${encodeURIComponent(id)}`,
    price,
    currency,
  });

  function setup(search: SearchProvider["search"]) {
    const calls: string[] = [];
    const provider: SearchProvider = {
      id: "fake",
      paid: false,
      supports: (c) => c === "AR" || c === "CO",
      search: async (q, signal) => {
        calls.push(q.country);
        return search(q, signal);
      },
    };
    const service = new OfferSearchService({ cache: new MemorySearchCache(), locks: new MemoryLocks(), timeoutMs: 500 });
    return { calls, service, slots: [{ provider, policy: PAID_POLICY }] };
  }

  it("filtra misma tienda y precios fuera de ±40 %, y ordena de más barata a más cara", async () => {
    const { service, slots } = setup(async () => [
      o("mercadolibre.com.ar", 80000), // misma tienda que el original
      o("tienda-a.com.ar", 95000),
      o("tienda-b.com.ar", 85000),
      o("tienda-c.com.ar", 300000), // otro producto
    ]);
    const [out] = await computeRelatedOffers({
      product, countries: ["AR"], slots, service, convert: makeConvert(null), recentlyViewed: true,
    });
    assert.equal(out?.replace, true);
    assert.deepEqual(out?.offers.map((x) => x.storeName), ["tienda-b.com.ar", "tienda-a.com.ar"]);
    assert.equal(Math.round((out?.offers[0]?.diffPct ?? 0) * 100), -15);
  });

  it("busca cada país por separado y la 2.ª vez sale del caché", async () => {
    const { service, slots, calls } = setup(async () => [o("tienda-a.com", 90000)]);
    const args = { product, countries: ["AR", "CO"], slots, service, convert: makeConvert(null), recentlyViewed: true };
    const first = await computeRelatedOffers(args);
    assert.deepEqual(calls, ["AR", "CO"]);
    assert.equal(first.length, 2);
    await computeRelatedOffers(args);
    assert.deepEqual(calls, ["AR", "CO"], "no vuelve a llamar al proveedor");
  });

  it("si el proveedor falla, replace=false (no se borran las ofertas guardadas)", async () => {
    const { service, slots } = setup(async () => {
      throw new Error("caído");
    });
    const [out] = await computeRelatedOffers({
      product, countries: ["AR"], slots, service, convert: makeConvert(null), recentlyViewed: true,
    });
    assert.equal(out?.replace, false);
    assert.deepEqual(out?.offers, []);
  });

  it("una búsqueda sin resultados SÍ reemplaza (el conjunto pasa a estar vacío)", async () => {
    const { service, slots } = setup(async () => []);
    const [out] = await computeRelatedOffers({
      product, countries: ["AR"], slots, service, convert: makeConvert(null), recentlyViewed: true,
    });
    assert.equal(out?.replace, true);
    assert.deepEqual(out?.offers, []);
  });

  it("respeta el límite, y sin tasas descarta las ofertas en otra moneda", async () => {
    const many = Array.from({ length: 15 }, (_, i) => o(`t${i}.com`, 90000 + i));
    const { service, slots } = setup(async () => [...many, o("usd-shop.com", 80, "USD")]);
    const [out] = await computeRelatedOffers({
      product, countries: ["AR"], slots, service, convert: makeConvert(null), recentlyViewed: true, limit: 5,
    });
    assert.equal(out?.offers.length, 5);
    assert.ok(out?.offers.every((x) => x.currency === "ARS"));
  });

  it("con tasas, convierte las ofertas en otra moneda y las compara", async () => {
    const { service, slots } = setup(async () => [o("usd-shop.com", 90, "USD")]);
    const [out] = await computeRelatedOffers({
      product, countries: ["AR"], slots, service, convert: makeConvert({ USD: 1, ARS: 1000 }), recentlyViewed: true,
    });
    assert.equal(out?.offers[0]?.priceInMainCurrency, 90000);
  });
});
