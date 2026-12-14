import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchUsdRates, parseUsdRates } from "./exchange-rates";

const good = { result: "success", rates: { USD: 1, EUR: 0.92, ARS: 1000, COP: 4000, CLP: 950, JPY: 150 } };

describe("parseUsdRates", () => {
  it("deja solo las monedas soportadas", () => {
    const s = parseUsdRates(good, new Date("2026-12-15T00:00:00Z"));
    assert.deepEqual(Object.keys(s.rates).sort(), ["ARS", "CLP", "COP", "EUR", "USD"]);
    assert.equal(s.base, "USD");
    assert.equal(s.fetchedAt, "2026-12-15T00:00:00.000Z");
  });
  it("lanza si falta una moneda soportada o la tasa no es válida", () => {
    assert.throws(() => parseUsdRates({ result: "success", rates: { USD: 1, EUR: 0.9 } }), /Falta la tasa de ARS/);
    assert.throws(() => parseUsdRates({ ...good, rates: { ...good.rates, ARS: -5 } }), /ARS/);
    assert.throws(() => parseUsdRates({ ...good, rates: { ...good.rates, COP: "x" } }), /COP/);
  });
  it("lanza si el proveedor no respondió success", () => {
    assert.throws(() => parseUsdRates({ result: "error" }), /inválida/);
    assert.throws(() => parseUsdRates(null), /inválida/);
  });
});

describe("fetchUsdRates", () => {
  it("usa el fetch inyectado y falla con un HTTP no exitoso", async () => {
    const ok = (async () => new Response(JSON.stringify(good))) as unknown as typeof fetch;
    assert.equal((await fetchUsdRates(ok)).rates.ARS, 1000);
    const down = (async () => new Response("x", { status: 503 })) as unknown as typeof fetch;
    await assert.rejects(() => fetchUsdRates(down), /503/);
  });
});
