import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { currentStreak, recentDays } from "./streak";

describe("racha de días anotados", () => {
  it("cuenta días seguidos hasta hoy, también entre meses", () => {
    assert.equal(currentStreak(["2026-12-02", "2026-12-01", "2026-11-30"], "2026-12-02"), 3);
  });
  it("si hoy falta, sigue viva desde ayer; si también falta ayer, vuelve a cero", () => {
    assert.equal(currentStreak(["2026-12-01", "2026-11-30"], "2026-12-02"), 2);
    assert.equal(currentStreak(["2026-11-30", "2026-11-29"], "2026-12-02"), 0);
    assert.equal(currentStreak([], "2026-12-02"), 0);
  });
  it("un hueco corta la cuenta", () => {
    assert.equal(currentStreak(["2026-12-02", "2026-11-30", "2026-11-29"], "2026-12-02"), 1);
  });
  it("los recientes son los últimos siete días, contando hoy", () => {
    assert.deepEqual(recentDays(["2026-11-25", "2026-11-26", "2026-12-02"], "2026-12-02"), ["2026-12-02", "2026-11-26"]);
  });
});
