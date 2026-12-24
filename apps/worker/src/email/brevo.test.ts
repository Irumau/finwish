import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSender, sendWithBrevo } from "./brevo";

const message = { from: "FinWish <hola@finwish.app>", to: "ana@test.com", subject: "Tu código", html: "<p>123456</p>", text: "123456" };

describe("correo por la API de Brevo", () => {
  it("separa nombre y dirección del remitente", () => {
    assert.deepEqual(parseSender("FinWish <hola@finwish.app>"), { name: "FinWish", email: "hola@finwish.app" });
    assert.deepEqual(parseSender('"Fin Wish" <a@b.co>'), { name: "Fin Wish", email: "a@b.co" });
    assert.deepEqual(parseSender("a@b.co"), { email: "a@b.co" });
  });
  it("manda la clave en el encabezado y el correo en el cuerpo", async () => {
    let sent: { url: string; init: RequestInit } | undefined;
    await sendWithBrevo(message, "clave", (async (url: string, init: RequestInit) => {
      sent = { url, init };
      return new Response("{}", { status: 201 });
    }) as typeof fetch);
    assert.equal(sent?.url, "https://api.brevo.com/v3/smtp/email");
    assert.equal((sent?.init.headers as Record<string, string>)["api-key"], "clave");
    const body = JSON.parse(String(sent?.init.body));
    assert.deepEqual(body.to, [{ email: "ana@test.com" }]);
    assert.equal(body.htmlContent, "<p>123456</p>");
  });
  it("si falla, el error no lleva el código, la dirección ni la clave", async () => {
    const fail = (async () => new Response(JSON.stringify({ code: "unauthorized", message: "ana@test.com 123456" }), { status: 401 })) as typeof fetch;
    await assert.rejects(sendWithBrevo(message, "clave", fail), (error: Error) => {
      assert.equal(error.message, "Brevo respondió 401 (unauthorized)");
      return true;
    });
  });
});
