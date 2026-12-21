import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { profileFromPayload } from "./google.profile";

describe("profileFromPayload", () => {
  it("acepta un token con correo verificado y normaliza el correo", () => {
    const p = profileFromPayload({
      sub: "123",
      email: " Ana@Gmail.com ",
      email_verified: true,
      given_name: "Ana",
      family_name: "Pérez",
    });
    assert.deepEqual(p, { sub: "123", email: "ana@gmail.com", firstName: "Ana", lastName: "Pérez" });
  });

  it("rechaza si Google no verificó el correo (o no lo informa)", () => {
    assert.equal(profileFromPayload({ sub: "1", email: "a@b.com", email_verified: false }), null);
    assert.equal(profileFromPayload({ sub: "1", email: "a@b.com" }), null);
  });

  it("rechaza si falta el identificador o el correo", () => {
    assert.equal(profileFromPayload({ email: "a@b.com", email_verified: true }), null);
    assert.equal(profileFromPayload({ sub: "1", email_verified: true }), null);
    assert.equal(profileFromPayload(undefined), null);
  });

  it("si faltan nombre y apellido los saca de `name` o usa valores por defecto", () => {
    const a = profileFromPayload({ sub: "1", email: "a@b.com", email_verified: true, name: "Juan Carlos Gómez" });
    assert.equal(a?.firstName, "Juan");
    assert.equal(a?.lastName, "Carlos Gómez");
    const b = profileFromPayload({ sub: "1", email: "a@b.com", email_verified: true });
    assert.equal(b?.firstName, "Usuario");
    assert.equal(b?.lastName, "-");
  });
});
