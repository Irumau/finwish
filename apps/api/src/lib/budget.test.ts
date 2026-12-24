import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  carriedInto,
  DEFAULT_BUDGET_SETTINGS,
  groupOf,
  guideProgress,
  savingsToReserve,
  updateBudgetSettingsSchema,
  type BudgetSettings,
} from "@finwish/shared-types";

const guided: BudgetSettings = { ...DEFAULT_BUDGET_SETTINGS, mode: "GUIDED" };
const month = (saved: string) => ({
  income: "1000.00",
  saving: { total: saved },
  byCategory: [
    { category: "alquiler", total: "400.00" },
    { category: "salidas", total: "100.00" },
    { category: "gimnasio", total: "50.00" },
  ],
});

describe("modo Guía", () => {
  it("reparte los ingresos y agrupa por categoría; las propias arrancan como gusto", () => {
    assert.deepEqual(guideProgress(month("50.00"), guided), {
      needs: { target: 50_000, used: 40_000 },
      wants: { target: 30_000, used: 15_000 },
      savings: { target: 20_000, used: 5_000 },
    });
    assert.equal(groupOf("gimnasio", { gimnasio: "NEED" }), "NEED");
    assert.equal(groupOf("constructor", {}), "WANT");
  });
  it("aparta del gasto diario lo que falta ahorrar, y solo en este modo", () => {
    assert.equal(savingsToReserve(month("50.00"), guided), 15_000);
    assert.equal(savingsToReserve(month("900.00"), guided), 0);
    assert.equal(savingsToReserve(month("50.00"), DEFAULT_BUDGET_SETTINGS), 0);
  });
  it("los porcentajes van juntos y no pasan de 100", () => {
    assert.equal(updateBudgetSettingsSchema.safeParse({ needsPercent: 60 }).success, false);
    assert.equal(updateBudgetSettingsSchema.safeParse({ needsPercent: 80, wantsPercent: 30 }).success, false);
    assert.equal(updateBudgetSettingsSchema.safeParse({ needsPercent: 70, wantsPercent: 30 }).success, true);
  });
});

describe("arrastre de lo que sobra", () => {
  const spent = (byMonth: Record<string, number>) => (m: string) => byMonth[m] ?? 0;
  it("se acumula entre meses y años", () => {
    const cap = [{ from: "2026-11", until: null, limit: 100, rollover: true }];
    assert.equal(carriedInto("2027-01", cap, spent({ "2026-11": 70, "2026-12": 110 })), 20);
    assert.equal(carriedInto("2026-11", cap, spent({})), 0);
  });
  it("pasarse no se descuenta del mes siguiente", () => {
    const cap = [{ from: "2026-11", until: null, limit: 100, rollover: true }];
    assert.equal(carriedInto("2026-12", cap, spent({ "2026-11": 500 })), 0);
  });
  it("cambiar el tope no cambia lo que ya había sobrado", () => {
    const caps = [
      { from: "2026-11", until: "2026-11", limit: 100, rollover: true },
      { from: "2026-12", until: null, limit: 900, rollover: true },
    ];
    assert.equal(carriedInto("2026-12", caps, spent({ "2026-11": 60 })), 40);
  });
  it("sin arrastre, o con un mes sin tope en el medio, no pasa nada", () => {
    assert.equal(carriedInto("2026-12", [{ from: "2026-11", until: null, limit: 100, rollover: false }], spent({})), 0);
    const gap = [
      { from: "2026-10", until: "2026-10", limit: 100, rollover: true },
      { from: "2026-12", until: null, limit: 100, rollover: true },
    ];
    assert.equal(carriedInto("2026-12", gap, spent({})), 0);
  });
});
