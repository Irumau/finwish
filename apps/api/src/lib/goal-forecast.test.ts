import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { arrivalDay, goalForecast, monthlyPace, monthText } from "@finwish/shared-types";

const today = "2026-12-24";
const money = (amount: string) => `$${amount}`;
const goal = (over: object = {}) => ({
  remaining: "300.00", saved: "100.00", targetDate: null, monthlyPace: "100.00", reached: false, status: "ACTIVE" as const, ...over,
});

describe("cuándo se llega a la meta", () => {
  it("el ritmo sale de los últimos 90 días, y con un solo aporte no hay ritmo", () => {
    assert.equal(monthlyPace({ recent: 90_000, contributions: 5, ageDays: 400 }), 30_000);
    assert.equal(monthlyPace({ recent: 90_000, contributions: 1, ageDays: 400 }), null);
  });
  it("dos aportes en pocos días cuentan como los de un mes entero", () => {
    assert.equal(monthlyPace({ recent: 20_000, contributions: 2, ageDays: 1 }), 20_000);
  });
  it("la fecha se acerca al aportar más y no aparece si queda demasiado lejos o no hay aportes recientes", () => {
    assert.equal(arrivalDay(30_000, 10_000, today), "2027-03-24");
    assert.equal(arrivalDay(30_000, 20_000, today), "2027-02-07");
    assert.equal(arrivalDay(30_000, 100, today), null);
    assert.equal(arrivalDay(30_000, 0, today), null);
  });
  it("nombra el mes, y el año solo si falta mucho", () => {
    assert.equal(monthText("2026-12-30", today), "este mes");
    assert.equal(monthText("2027-03-24", today), "en marzo");
    assert.equal(monthText("2028-03-24", today), "en marzo de 2028");
  });
  it("con una fecha elegida dice si llega a tiempo o cuánto sumar por mes", () => {
    assert.equal(goalForecast(goal(), money, today).text, "A este ritmo llegás en marzo.");
    assert.equal(goalForecast(goal({ targetDate: "2027-06-01" }), money, today).text, "A este ritmo llegás en marzo, a tiempo para tu fecha.");
    assert.equal(
      goalForecast(goal({ targetDate: "2027-02-22" }), money, today).text,
      "A este ritmo llegás en marzo. Para llegar el 22/2, sumá $150 por mes.",
    );
    assert.equal(goalForecast(goal({ targetDate: "2026-01-01" }), money, today).text, "A este ritmo llegás en marzo.");
  });
  it("sin ritmo invita a seguir, y no dice nada si ya se alcanzó", () => {
    assert.equal(goalForecast(goal({ monthlyPace: null }), money, today).text, "Con otro aporte te decimos cuándo llegás.");
    assert.equal(goalForecast(goal({ monthlyPace: null, saved: "0.00" }), money, today).text, null);
    assert.equal(goalForecast(goal({ reached: true }), money, today).text, null);
  });
});
