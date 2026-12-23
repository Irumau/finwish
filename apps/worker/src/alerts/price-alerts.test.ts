import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decidePriceAlert, isImportStore, priceDropPercent, type SentPriceAlert } from "@finwish/shared-types";
import { renderEmail } from "../email/templates";

const day = (n: number) => new Date(Date.UTC(2026, 11, n));
const base = { price: 100, savedPrice: 100, targetPrice: null, desiredPrice: null, sent: [], history: [] };
const sent = (over: Partial<SentPriceAlert> = {}): SentPriceAlert => ({ kind: "DROP", price: 90, desiredPrice: null, sentAt: day(10), ...over });

describe("decidePriceAlert", () => {
  it("avisa si bajó 3 % o más desde que se guardó; no por menos ni si subió", () => {
    assert.equal(decidePriceAlert({ ...base, price: 97 }), "DROP");
    assert.equal(decidePriceAlert({ ...base, price: 98 }), null);
    assert.equal(decidePriceAlert({ ...base, price: 120 }), null);
    assert.equal(decidePriceAlert({ ...base, price: 50, savedPrice: null }), null);
  });
  it("no repite el aviso mientras el precio sigue igual, pero sí si baja otro 3 %", () => {
    assert.equal(decidePriceAlert({ ...base, price: 90, sent: [sent()] }), null);
    assert.equal(decidePriceAlert({ ...base, price: 87, sent: [sent()] }), "DROP");
  });
  it("vuelve a avisar si el precio había subido y bajó de nuevo", () => {
    const history = [{ price: 110, recordedAt: day(12) }];
    assert.equal(decidePriceAlert({ ...base, price: 90, sent: [sent()], history }), "DROP");
    assert.equal(decidePriceAlert({ ...base, price: 90, sent: [sent()], history: [{ price: 110, recordedAt: day(9) }] }), null);
  });
  it("llegar al precio que quiere pagar tiene prioridad y avisa aunque no haya bajado", () => {
    assert.equal(decidePriceAlert({ ...base, price: 80, targetPrice: 85, desiredPrice: "85.00" }), "TARGET");
    assert.equal(decidePriceAlert({ ...base, price: 100, targetPrice: 100, desiredPrice: "100.00" }), "TARGET");
  });
  it("después de un aviso TARGET no manda además el de DROP al día siguiente", () => {
    const target = sent({ kind: "TARGET", price: 80, desiredPrice: "85.00" });
    assert.equal(decidePriceAlert({ ...base, price: 80, targetPrice: 85, desiredPrice: "85.00", sent: [target] }), null);
  });
  it("un aviso DROP anterior no tapa el de llegar al precio, y cambiar ese precio vuelve a habilitarlo", () => {
    assert.equal(decidePriceAlert({ ...base, price: 89, targetPrice: 89, desiredPrice: "89.00", sent: [sent()] }), "TARGET");
    const target = sent({ kind: "TARGET", price: 80, desiredPrice: "85.00" });
    assert.equal(decidePriceAlert({ ...base, price: 80, targetPrice: 82, desiredPrice: "82.00", sent: [target] }), "TARGET");
  });
});

describe("priceDropPercent", () => {
  it("redondea y descarta lo que no es una baja", () => {
    assert.equal(priceDropPercent(100, 88), 12);
    assert.equal(priceDropPercent(100, 99.9), null);
    assert.equal(priceDropPercent(100, 130), null);
    assert.equal(priceDropPercent(null, 10), null);
  });
});

describe("isImportStore", () => {
  it("reconoce las tiendas de importación con sus variantes de nombre", () => {
    for (const name of ["Ubuy Argentina", "Tiendamía", "tiendamia.com", "Desertcart", "eBay - vendedor_1"]) {
      assert.equal(isImportStore(name, "AR"), true, name);
    }
  });
  it("no marca tiendas locales, ni eBay dentro de Estados Unidos", () => {
    for (const name of ["Mercado Libre", "Frávega", "Cubuy Hogar"]) assert.equal(isImportStore(name, "AR"), false, name);
    assert.equal(isImportStore("eBay", "US"), false);
  });
});

describe("correo de aviso de precio", () => {
  const data = {
    type: "price-alert", to: "a@b.com", firstName: "Mauricio", kind: "DROP", title: "Teclado <b>F75</b>", storeName: "Tienda",
    price: "88000.00", savedPrice: "100000.00", currency: "ARS", desiredPrice: null, userCurrency: "ARS",
  } as const;
  it("dice cuánto bajó y escapa el título que viene de la tienda", () => {
    const mail = renderEmail(data, { webUrl: "http://localhost:5174" });
    assert.match(mail.subject, /^Bajó 12 %/);
    assert.ok(mail.html.includes("88.000") && mail.html.includes("100.000"));
    assert.ok(!mail.html.includes("<b>F75"));
    assert.match(mail.text, /Perfil/);
  });
  it("cuando llega al precio elegido lo dice, aunque esté más caro que al guardarlo", () => {
    const mail = renderEmail({ ...data, kind: "TARGET", desiredPrice: "90.00", userCurrency: "USD", savedPrice: "80000.00" }, { webUrl: "http://localhost:5174" });
    assert.match(mail.subject, /^Llegó a tu precio/);
    assert.ok(!mail.text.includes("menos que cuando"));
  });
});
