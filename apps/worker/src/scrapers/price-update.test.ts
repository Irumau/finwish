import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planPriceUpdate, sameCurrency } from "./price-update";

const HOUR = 3600_000;
const now = new Date("2026-12-15T06:30:00Z");
const base = { now };

describe("planPriceUpdate", () => {
  it("sin historial: guarda el primer punto", () => {
    const p = planPriceUpdate({ ...base, oldPrice: 1000, newPrice: 1000, lastPoint: null });
    assert.equal(p.insertPoint, true);
    assert.equal(p.significantChange, false);
  });
  it("mismo precio y punto reciente (menos de 20 h): no repite el punto", () => {
    const lastPoint = { price: 1000, recordedAt: new Date(now.getTime() - 5 * HOUR) };
    const p = planPriceUpdate({ ...base, oldPrice: 1000, newPrice: 1000, lastPoint });
    assert.equal(p.insertPoint, false);
  });
  it("mismo precio pero el último punto es de ayer: guarda uno nuevo (un punto por día)", () => {
    const lastPoint = { price: 1000, recordedAt: new Date(now.getTime() - 24 * HOUR) };
    assert.equal(planPriceUpdate({ ...base, oldPrice: 1000, newPrice: 1000, lastPoint }).insertPoint, true);
  });
  it("el precio cambió: guarda el punto aunque sea reciente", () => {
    const lastPoint = { price: 1000, recordedAt: new Date(now.getTime() - 1 * HOUR) };
    assert.equal(planPriceUpdate({ ...base, oldPrice: 1000, newPrice: 950, lastPoint }).insertPoint, true);
  });
  it("cambio de 5 % o más es significativo; menos, no", () => {
    const lastPoint = null;
    assert.equal(planPriceUpdate({ ...base, oldPrice: 1000, newPrice: 950, lastPoint }).significantChange, true);
    assert.equal(planPriceUpdate({ ...base, oldPrice: 1000, newPrice: 1050, lastPoint }).significantChange, true);
    assert.equal(planPriceUpdate({ ...base, oldPrice: 1000, newPrice: 960, lastPoint }).significantChange, false);
  });
  it("sin precio anterior no hay 'cambio significativo'", () => {
    const p = planPriceUpdate({ ...base, oldPrice: null, newPrice: 500, lastPoint: null });
    assert.equal(p.significantChange, false);
  });
});

describe("sameCurrency", () => {
  it("un precio en otra moneda no reemplaza al guardado", () => {
    assert.equal(sameCurrency({ currentPrice: "25.99", currency: "USD" }, "ARS"), false);
    assert.equal(sameCurrency({ currentPrice: "25.99", currency: "USD" }, "USD"), true);
  });
  it("sin precio guardado, vale cualquier moneda", () => {
    assert.equal(sameCurrency({ currentPrice: null, currency: "USD" }, "ARS"), true);
    assert.equal(sameCurrency({ currentPrice: "10.00", currency: null }, "ARS"), true);
  });
});
