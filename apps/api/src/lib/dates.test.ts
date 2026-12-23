import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { currentMonthRange, dayRange } from "@finwish/shared-types";

const iso = (range: { start: Date; endExclusive: Date }) => [range.start.toISOString(), range.endExclusive.toISOString()];
const BA = "America/Argentina/Buenos_Aires";

describe("días y meses en la zona horaria de la persona", () => {
  it("en Buenos Aires el día va de 03:00 a 03:00 UTC; sin zona, UTC", () => {
    assert.deepEqual(iso(dayRange("2026-11-30", BA)), ["2026-11-30T03:00:00.000Z", "2026-12-01T03:00:00.000Z"]);
    assert.deepEqual(iso(dayRange("2026-11-30")), ["2026-11-30T00:00:00.000Z", "2026-12-01T00:00:00.000Z"]);
  });
  it("los días de cambio de hora duran 23 o 25 horas", () => {
    const hours = (d: string) => (dayRange(d, "Europe/Madrid").endExclusive.getTime() - dayRange(d, "Europe/Madrid").start.getTime()) / 3_600_000;
    assert.deepEqual([hours("2026-03-29"), hours("2026-10-25"), hours("2026-06-10")], [23, 25, 24]);
  });
  it("el mes actual es el de la persona: el 30 a las 22:00 en Buenos Aires sigue siendo noviembre", () => {
    const night = new Date("2026-12-01T01:00:00Z");
    assert.deepEqual(currentMonthRange(night, BA), { from: "2026-11-01", to: "2026-11-30" });
    assert.deepEqual(currentMonthRange(night), { from: "2026-12-01", to: "2026-12-31" });
  });
});
