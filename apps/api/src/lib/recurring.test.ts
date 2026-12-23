import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextOccurrence, occurrencesUntil } from "@finwish/shared-types";

describe("fechas de los movimientos que se repiten", () => {
  it("todos los días y todas las semanas", () => {
    assert.equal(nextOccurrence("2026-12-23", "DAILY", "2026-12-31"), "2027-01-01");
    assert.equal(nextOccurrence("2026-12-23", "WEEKLY", "2026-12-23"), "2026-12-30");
    assert.equal(nextOccurrence("2026-12-23", "WEEKLY", "2027-01-05"), "2027-01-06");
  });
  it("el 31 cae a fin de mes en los meses cortos y vuelve al 31", () => {
    assert.deepEqual(occurrencesUntil("2027-01-31", "MONTHLY", "2027-01-31", "2027-05-31"), [
      "2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31",
    ]);
    assert.equal(nextOccurrence("2027-01-31", "MONTHLY", "2028-02-01"), "2028-02-29");
  });
  it("si se cargó con una fecha vieja, sigue en la próxima que todavía no llegó", () => {
    assert.equal(nextOccurrence("2026-10-05", "MONTHLY", "2026-12-23"), "2027-01-05");
    assert.equal(nextOccurrence("2026-12-23", "MONTHLY", "2026-12-23"), "2027-01-23");
  });
  it("si empieza más adelante, la primera es esa misma", () => {
    assert.equal(nextOccurrence("2026-12-28", "MONTHLY", "2026-12-23"), "2026-12-28");
  });
  it("sin fechas pendientes en el período no devuelve nada", () => {
    assert.deepEqual(occurrencesUntil("2027-01-05", "MONTHLY", "2027-01-05", "2026-12-31"), []);
  });
});
