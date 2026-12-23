import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dailyAllowance } from "@finwish/shared-types";

describe("cuánto se puede gastar hoy sin tocar el ahorro", () => {
  it("reparte el disponible en los días que quedan, contando hoy", () => {
    assert.deepEqual(dailyAllowance({ available: 90_000, spentToday: 0, daysLeft: 9 }), { limit: 10_000, left: 10_000, fromTomorrow: 11_250 });
  });
  it("gastar hoy baja lo que queda de hoy, no el límite", () => {
    assert.deepEqual(dailyAllowance({ available: 86_000, spentToday: 4_000, daysLeft: 9 }), { limit: 10_000, left: 6_000, fromTomorrow: 10_750 });
  });
  it("si hoy se pasó, lo recalcula para los días que siguen", () => {
    assert.deepEqual(dailyAllowance({ available: 72_000, spentToday: 18_000, daysLeft: 9 }), { limit: 10_000, left: 0, fromTomorrow: 9_000 });
  });
  it("sin disponible no queda nada, y el último día queda todo", () => {
    assert.deepEqual(dailyAllowance({ available: -5_000, spentToday: 8_000, daysLeft: 2 }), { limit: 1_500, left: 0, fromTomorrow: 0 });
    assert.deepEqual(dailyAllowance({ available: 7_000, spentToday: 3_000, daysLeft: 1 }), { limit: 10_000, left: 7_000, fromTomorrow: null });
  });
});
