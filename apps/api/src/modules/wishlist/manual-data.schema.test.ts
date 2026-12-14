import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { manualProductDataSchema } from "@finwish/shared-types";

describe("manualProductDataSchema", () => {
  it("acepta precio y moneda; normaliza la moneda a mayúsculas; el título es opcional", () => {
    const r = manualProductDataSchema.safeParse({ price: 25624, currency: "ars" });
    assert.equal(r.success && r.data.currency, "ARS");
    assert.equal(manualProductDataSchema.safeParse({ title: "  Remera  ", price: 10.5, currency: "USD" }).data?.title, "Remera");
  });
  it("rechaza precio 0, negativo, con más de 2 decimales o fuera de rango", () => {
    for (const price of [0, -5, 10.999, 10_000_000_000]) {
      assert.equal(manualProductDataSchema.safeParse({ price, currency: "USD" }).success, false, String(price));
    }
  });
  it("rechaza precio como texto, falta de precio o de moneda, y monedas no soportadas", () => {
    assert.equal(manualProductDataSchema.safeParse({ price: "10", currency: "USD" }).success, false);
    assert.equal(manualProductDataSchema.safeParse({ currency: "USD" }).success, false);
    assert.equal(manualProductDataSchema.safeParse({ price: 10 }).success, false);
    assert.equal(manualProductDataSchema.safeParse({ price: 10, currency: "XYZ" }).success, false);
  });
  it("rechaza un título vacío o de más de 500 caracteres", () => {
    assert.equal(manualProductDataSchema.safeParse({ title: "   ", price: 10, currency: "USD" }).success, false);
    assert.equal(manualProductDataSchema.safeParse({ title: "a".repeat(501), price: 10, currency: "USD" }).success, false);
  });
});
