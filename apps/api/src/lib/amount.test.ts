import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseAmount } from "@finwish/shared-types";

describe("parseAmount: lo que se escribe en un campo de monto", () => {
  it("entiende miles con punto, decimales con coma y decimales con punto", () => {
    const cases: [string, number][] = [
      ["250.000", 250000], ["1.250.000", 1250000], ["1.250,50", 1250.5], ["1250,50", 1250.5],
      ["1250.5", 1250.5], ["90000.00", 90000], ["1250", 1250], [" 12 500 ", 12500], ["0,99", 0.99],
    ];
    for (const [text, value] of cases) assert.equal(parseAmount(text), value, text);
  });
  it("lo que no es un monto da NaN, incluido el campo vacío", () => {
    for (const text of ["", "  ", "abc", "1,2,3", "$100"]) assert.ok(Number.isNaN(parseAmount(text)), text);
  });
});
