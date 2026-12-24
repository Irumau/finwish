import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LOGO_CID, escapeHtml, renderEmail, safeName } from "./templates";

const opts = { webUrl: "http://localhost:5174", logoSrc: `cid:${LOGO_CID}` };
const verify = { type: "verify-email", to: "a@b.com", firstName: "Mauricio", code: "042917", expiresInMinutes: 15 } as const;

describe("renderEmail", () => {
  it("verificación: el código está en asunto, html y texto, y el logo va incrustado", () => {
    const mail = renderEmail(verify, opts);
    assert.match(mail.subject, /042917/);
    assert.ok(mail.html.includes("042917"));
    assert.ok(mail.text.includes("042917"));
    assert.ok(mail.html.includes(`src="cid:${LOGO_CID}"`));
    assert.ok(mail.html.includes("#5B2BD1"), "usa el violeta de la marca");
    assert.ok(mail.html.includes("#FF6FB5"), "usa el rosa de la marca");
    assert.ok(mail.html.includes("Vence en 15 minutos"));
  });

  it("sin logo adjunto no deja una imagen rota", () => {
    const mail = renderEmail(verify, { webUrl: opts.webUrl });
    assert.ok(!mail.html.includes("<img"));
    assert.ok(mail.html.includes("Wish</span>"));
  });

  it("recuperación: asunto y título propios, sin botón", () => {
    const mail = renderEmail({ ...verify, type: "reset-password" }, opts);
    assert.match(mail.subject, /contraseña/);
    assert.ok(mail.html.includes("Cambiá tu contraseña"));
    assert.ok(!mail.html.includes("Abrir FinWish"));
  });

  it("aviso de cambio: sin código y con botón a la web", () => {
    const mail = renderEmail({ type: "password-changed", to: "a@b.com", firstName: "Mauricio" }, opts);
    assert.ok(mail.html.includes("Abrir FinWish"));
    assert.ok(mail.html.includes('href="http://localhost:5174"'));
    assert.ok(!/\d{6}/.test(mail.text));
  });

  it("crear contraseña: lleva el código y su propio título", () => {
    const mail = renderEmail({ ...verify, type: "create-password" }, opts);
    assert.match(mail.subject, /042917.*crear/);
    assert.ok(mail.html.includes("Creá tu contraseña") && mail.text.includes("042917"));
  });

  it("confirmar correo nuevo: lleva el código y su propio título", () => {
    const mail = renderEmail({ ...verify, type: "change-email" }, opts);
    assert.match(mail.subject, /042917.*correo/);
    assert.ok(mail.html.includes("Confirmá tu correo nuevo") && mail.text.includes("042917"));
  });

  it("cambio de correo: avisa a dónde cambió, sin código ni botón", () => {
    const mail = renderEmail({ type: "email-changed", to: "a@b.com", firstName: "Mauricio", newEmail: "o***@gmail.com" }, opts);
    assert.ok(mail.html.includes("o***@gmail.com") && mail.text.includes("o***@gmail.com"));
    assert.ok(!mail.html.includes("Abrir FinWish") && !/\d{6}/.test(mail.text));
  });

  it("escapa HTML en el nombre (no se puede inyectar marcado)", () => {
    const mail = renderEmail({ ...verify, firstName: '<script>alert("x")</script>' }, opts);
    assert.ok(!mail.html.includes("<script>"));
    assert.ok(!mail.html.includes("&lt;script&gt;")); // ni siquiera como texto
  });

  it("un nombre con una dirección web no llega como enlace, y uno normal queda igual", () => {
    const mail = renderEmail({ ...verify, firstName: "Ganaste! entrá a https://premio.com/x ya mismo que se termina" }, opts);
    for (const body of [mail.html, mail.text]) assert.ok(!body.includes("premio.com") && !body.includes("https://premio"));
    for (const name of ["María José", "O'Connor", "Ana-Lía", "Núñez Jr."]) assert.equal(safeName(name), name);
  });

  it("escapeHtml cubre los 5 caracteres especiales", () => {
    assert.equal(escapeHtml(`<&>"'`), "&lt;&amp;&gt;&quot;&#39;");
  });
});
