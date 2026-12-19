import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateOtp, hashOtp, safeEqualHex } from "./otp.crypto";

const SECRET = "s".repeat(32);

describe("otp.crypto", () => {
  it("generateOtp da siempre 6 dígitos (con ceros a la izquierda)", () => {
    for (let i = 0; i < 2000; i++) assert.match(generateOtp(), /^\d{6}$/);
  });

  it("el hash depende del propósito, del correo y del código", () => {
    const base = hashOtp(SECRET, "verify", "a@b.com", "123456");
    assert.equal(base, hashOtp(SECRET, "verify", "a@b.com", "123456"));
    assert.notEqual(base, hashOtp(SECRET, "reset", "a@b.com", "123456"));
    assert.notEqual(base, hashOtp(SECRET, "verify", "c@d.com", "123456"));
    assert.notEqual(base, hashOtp(SECRET, "verify", "a@b.com", "123457"));
    assert.notEqual(base, hashOtp("t".repeat(32), "verify", "a@b.com", "123456"));
  });

  it("safeEqualHex compara bien y no explota con largos distintos o vacíos", () => {
    const h = hashOtp(SECRET, "verify", "a@b.com", "123456");
    assert.equal(safeEqualHex(h, h), true);
    assert.equal(safeEqualHex(h, hashOtp(SECRET, "verify", "a@b.com", "000000")), false);
    assert.equal(safeEqualHex(h, "ab"), false);
    assert.equal(safeEqualHex("", ""), false);
  });
});
