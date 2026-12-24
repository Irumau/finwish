import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isChallengeUrl, looksBlocked } from "./blocked-page";

describe("looksBlocked", () => {
  it("detecta el captcha de Amazon y la pantalla de Cloudflare en páginas chicas", () => {
    assert.equal(looksBlocked("<html><body><h4>Enter the characters you see below</h4></body></html>"), true);
    assert.equal(looksBlocked("<title>Just a moment...</title>"), true);
    assert.equal(looksBlocked("<h1>Access Denied</h1>"), true);
  });
  it("403 y 429 son bloqueo aunque la página no diga nada", () => {
    assert.equal(looksBlocked("<html></html>", 403), true);
    assert.equal(looksBlocked("<html></html>", 429), true);
    assert.equal(looksBlocked("<html></html>", 200), false);
  });
  it("una página de producto real (grande) no se confunde con un bloqueo aunque mencione esas frases", () => {
    const big = `<html>${"x".repeat(200_000)} unusual traffic Access Denied</html>`;
    assert.equal(looksBlocked(big, 200), false);
  });
  it("una página normal chica sin esas frases no es bloqueo", () => {
    assert.equal(looksBlocked("<html><body><h1>Monitor 27</h1></body></html>"), false);
  });
  it("detecta el captcha de Temu por el texto visible aunque la página sea enorme", () => {
    const big = `<html>${"x".repeat(600_000)}</html>`;
    const visible = "Verificación de seguridad\nHaz clic en el tipo de vehículo que aparece más veces\nEnviar";
    assert.equal(looksBlocked(big, 200, visible), true);
    assert.equal(looksBlocked(big, 200), false, "sin texto visible no se arriesga un falso positivo");
    assert.equal(looksBlocked(big, 200, "Camisa de hombre $ 12.500 Agregar al carrito"), false);
  });
  it("detecta la redirección a una verificación anti-bot por la URL final (caso real de Shein)", () => {
    const challenge =
      "https://arg.shein.com/risk/challenge?captcha_type=909&redirection=https%3A%2F%2Farg.shein.com%2Fx-p-1.html&risk-id=E49";
    assert.equal(looksBlocked("<html>" + "x".repeat(100_000) + "</html>", 200, "", challenge), true);
    assert.equal(isChallengeUrl("https://www.amazon.com/errors_page/validateCaptcha"), true);
    assert.equal(isChallengeUrl("https://www.mercadolibre.com.ar/gz/account-verification?go=x"), true);
  });
  it("una URL de producto normal no es una verificación (ni siquiera si el slug dice captcha)", () => {
    assert.equal(isChallengeUrl("https://arg.shein.com/Dress-p-580192397.html"), false);
    assert.equal(isChallengeUrl("https://tienda.com/p/captcha-solver-pro"), false);
    assert.equal(isChallengeUrl("no es una url"), false);
  });
});
