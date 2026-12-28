import { amazonCurrencyCookie } from "./amazon-currency";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isGenericPageTitle, parseProductPage } from "./site-extractors";
import { parseProductHtml } from "./level1-http.scraper";

// OJO: este HTML es SINTÉTICO, armado con la estructura conocida de las páginas de Amazon.
// No es una captura real; sirve para verificar la lógica. Si Amazon cambia su HTML, hay que
// actualizar los selectores con una página real (pnpm --filter @finwish/worker scrape:debug <url> --save).
const amazonPage = (priceBlock: string) => `
<html><head><meta name="title" content="Amazon.com: Sceptre Monitor"></head><body>
  <span id="productTitle">   Sceptre 27-inch   FHD Gaming Monitor 165Hz   </span>
  <img id="landingImage" src="https://m.media-amazon.com/images/I/abc.jpg">
  <div id="corePrice_feature_div">${priceBlock}</div>
</body></html>`;

describe("parseProductPage: Amazon", () => {
  it("toma título, imagen y el precio ACTUAL (no el tachado de lista)", () => {
    const html = amazonPage(`
      <span class="a-price a-text-price"><span class="a-offscreen">$249.99</span></span>
      <span class="a-price"><span class="a-offscreen">$189.99</span></span>`);
    const d = parseProductPage(html, "https://www.amazon.com/dp/B0CHHSFMRL");
    assert.equal(d.title, "Sceptre 27-inch FHD Gaming Monitor 165Hz");
    assert.equal(d.price, 189.99);
    assert.equal(d.currency, "USD");
    assert.equal(d.storeName, "Amazon");
    assert.equal(d.imageUrl, "https://m.media-amazon.com/images/I/abc.jpg");
    assert.equal(d.source, "site");
  });
  it("el título es el del producto, no el <title> de la pestaña con prefijo y categoría (caso real)", () => {
    const html = `<html><head><title>Amazon.com: Marvel Titan Hero Series Action Figure Multipack : Toys &amp; Games</title></head>
      <body><span id="productTitle"> Marvel Titan Hero Series Action Figure Multipack </span>
      <div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">$38.99</span></span></div></body></html>`;
    const d = parseProductPage(html, "https://www.amazon.com/dp/B08TQB3CDZ");
    assert.equal(d.title, "Marvel Titan Hero Series Action Figure Multipack");
    assert.deepEqual([d.price, d.currency], [38.99, "USD"]);
  });
  it("la moneda sale del país de la tienda (amazon.com.mx → MXN, amazon.es → EUR)", () => {
    const mx = parseProductPage(amazonPage('<span class="a-price"><span class="a-offscreen">$1,299.00</span></span>'), "https://www.amazon.com.mx/dp/B0CHHSFMRL");
    assert.deepEqual([mx.price, mx.currency], [1299, "MXN"]);
    const es = parseProductPage(amazonPage('<span class="a-price"><span class="a-offscreen">1.299,00 €</span></span>'), "https://www.amazon.es/dp/B0CHHSFMRL");
    assert.deepEqual([es.price, es.currency], [1299, "EUR"]);
  });
  it("lee el número visible cuando el texto oculto viene vacío (caso real), sin tomar el precio por unidad", () => {
    const visible = (n: string, f: string) => `<span aria-hidden="true"><span class="a-price-symbol">US$</span><span class="a-price-whole">${n}<span class="a-price-decimal">.</span></span><span class="a-price-fraction">${f}</span></span>`;
    const html = amazonPage(`<span class="a-price"><span class="a-offscreen"> </span>${visible("38", "99")}</span>
      <span class="a-price"><span class="a-offscreen">US$6.50</span></span>`);
    const d = parseProductPage(html, "https://www.amazon.com/dp/B08TQB3CDZ");
    assert.deepEqual([d.price, d.currency], [38.99, "USD"]);
  });
  it("no toma un precio convertido a la moneda de quien mira (caso real desde Argentina)", () => {
    const html = amazonPage(`<span class="a-price"><span class="a-offscreen">ARS42,343.48</span></span>
      <input type="hidden" id="twister-plus-price-data-price" value="42343.48"><input type="hidden" id="twister-plus-price-data-price-unit" value="ARS">`);
    const d = parseProductPage(html, "https://www.amazon.com/dp/B0FMKQKK1D");
    assert.deepEqual([d.price, d.currency], [undefined, undefined]);
  });
  it("le pide a cada Amazon su propia moneda, y a nadie más", () => {
    const cookie = (url: string) => amazonCurrencyCookie(new URL(url))?.value;
    assert.deepEqual(["https://www.amazon.com/dp/B0", "https://amazon.com.mx/dp/B0", "https://www.amazon.es/dp/B0"].map(cookie), ["USD", "MXN", "EUR"]);
    assert.deepEqual(["https://amazon.com.malo.com/", "https://tienda.com/", "https://noamazon.com/"].map(cookie), [undefined, undefined, undefined]);
  });
  it("sin precio a la vista, usa el del formulario de compra", () => {
    const html = amazonPage('<input type="hidden" id="twister-plus-price-data-price" value="38.99"><input type="hidden" id="twister-plus-price-data-price-unit" value="US$">');
    const d = parseProductPage(html, "https://www.amazon.com/dp/B08TQB3CDZ");
    assert.deepEqual([d.price, d.currency], [38.99, "USD"]);
  });
  it("si no hay precio visible (agotado, captcha) no inventa uno", () => {
    const d = parseProductPage(amazonPage(""), "https://www.amazon.com/dp/B0CHHSFMRL");
    assert.equal(d.price, undefined);
    assert.equal(d.title, "Sceptre 27-inch FHD Gaming Monitor 165Hz");
  });
  it("no pisa datos que el parser genérico ya obtuvo (JSON-LD)", () => {
    const html = `<html><head><script type="application/ld+json">{"@type":"Product","name":"Desde JSON-LD","offers":{"@type":"Offer","price":"150.00","priceCurrency":"USD"}}</script></head>
      <body><span id="productTitle">Otro título</span><span class="a-price"><span class="a-offscreen">$999.00</span></span></body></html>`;
    const d = parseProductPage(html, "https://www.amazon.com/dp/B0CHHSFMRL");
    assert.equal(d.title, "Desde JSON-LD");
    assert.equal(d.price, 150);
  });
  it("otras tiendas siguen usando solo el parser genérico", () => {
    const d = parseProductPage('<html><body><span id="productTitle">x</span></body></html>', "https://tienda.com/p/1");
    assert.equal(d.title, undefined);
    assert.equal(d.source, "none");
  });
});

// HTML SINTÉTICO que reproduce lo que se comprobó en páginas reales (guardadas con scrape:debug).
describe("parseProductPage: Shein", () => {
  const shein = (currencyMeta: string) => `<html><head>
    <meta property="og:title" content="Camiseta de hombre | SHEIN">
    <meta property="product:price:amount" content="25624">
    <meta property="product:price:currency" content="${currencyMeta}">
    <meta property="og:site_name" content="SHEIN"></head>
    <body><script>window.gbRawData = {"bsLibsEnvs":{"lang":"arg","langPath":"","currency":"ARS","csrf_token":"x"}}</script></body></html>`;
  it("la moneda sale de la configuración del sitio y no del metadato OpenGraph (que dice USD)", () => {
    const d = parseProductPage(shein("USD"), "https://arg.shein.com/camiseta-p-494505280.html");
    assert.deepEqual([d.price, d.currency], [25624, "ARS"]);
  });
  it("si la página no trae esa configuración, no inventa nada (queda lo que dé el parser genérico)", () => {
    const html = shein("USD").replace('"bsLibsEnvs":{"lang":"arg","langPath":"","currency":"ARS","csrf_token":"x"}', '"otra":1');
    const d = parseProductPage(html, "https://arg.shein.com/camiseta-p-494505280.html");
    assert.equal(d.currency, "USD");
  });
  it("si el precio ya vino del JSON-LD no se pisa su moneda", () => {
    const html = `<html><head><script type="application/ld+json">{"@type":"Product","name":"X","offers":{"@type":"Offer","price":"100","priceCurrency":"EUR"}}</script></head>
      <body><script>{"bsLibsEnvs":{"currency":"ARS"}}</script></body></html>`;
    const d = parseProductPage(html, "https://es.shein.com/x-p-1.html");
    assert.deepEqual([d.price, d.currency, d.source], [100, "EUR", "json-ld"]);
  });
});

describe("parseProductPage: AliExpress", () => {
  it('corrige el nombre de tienda "aliexpress." y respeta el precio del JSON-LD', () => {
    const html = `<html><head><meta property="og:site_name" content="aliexpress.">
      <script type="application/ld+json">{"@type":"Product","name":"Gafas","offers":{"@type":"Offer","priceCurrency":"ARS","price":"13617."}}</script></head></html>`;
    const d = parseProductPage(html, "https://es.aliexpress.com/item/1005013716800843.html");
    assert.deepEqual([d.storeName, d.price, d.currency], ["AliExpress", 13617, "ARS"]);
  });
});

describe("títulos genéricos de login/bloqueo", () => {
  const page = (title: string, extra = "") => `<html><head><title>${title}</title>${extra}</head><body></body></html>`;

  it("descarta 'Temu | Iniciar sesión' cuando no hay precio", () => {
    const data = parseProductPage(page("Temu | Iniciar sesión"), "https://www.temu.com/ar/goods.html?goods_id=1");
    assert.equal(data.title, undefined);
  });

  it("descarta títulos de captcha/bloqueo sin precio", () => {
    for (const t of ["Robot Check", "Just a moment...", "Access Denied", "Sign in"]) {
      assert.equal(parseProductPage(page(t), "https://example.com/p/1").title, undefined, t);
    }
  });

  it("conserva el título de un producto real", () => {
    const data = parseProductPage(page("Zapatillas Running Hombre"), "https://example.com/p/1");
    assert.equal(data.title, "Zapatillas Running Hombre");
  });

  it("no confunde productos cuyo nombre contiene 'login' u otras palabras sueltas", () => {
    assert.equal(isGenericPageTitle("Teclado Logitech MX Keys"), false);
    assert.equal(isGenericPageTitle("Cable de acceso remoto USB"), false);
  });

  it("detecta variantes con separador", () => {
    assert.equal(isGenericPageTitle("Temu | Iniciar sesión"), true);
    assert.equal(isGenericPageTitle("Amazon - Sign in"), true);
    assert.equal(isGenericPageTitle("Iniciar sesión"), true);
  });
});

describe("nivel 1: títulos que no son del producto", () => {
  const page = (title: string, extra = "") => `<html><head><title>${title}</title>${extra}</head><body></body></html>`;

  it("descarta el título de login de Temu en el parser del nivel 1", () => {
    const data = parseProductHtml(page("Temu | Iniciar sesión"), "https://www.temu.com/ar/goods.html?goods_id=1");
    assert.equal(data.title, undefined);
  });

  it("descarta un título que es solo el nombre de la tienda (pantalla de verificación de Mercado Libre)", () => {
    const data = parseProductHtml(page("Mercado Libre"), "https://www.mercadolibre.com.ar/gz/account-verification");
    assert.equal(data.title, undefined);
    assert.equal(parseProductHtml(page("Amazon.com"), "https://www.amazon.com/dp/B0").title, undefined);
  });

  it("conserva un título con el nombre de la tienda dentro de un producto real", () => {
    const data = parseProductHtml(page("Monitor Gamer LG - Mercado Libre"), "https://www.mercadolibre.com.ar/p/MLA1");
    assert.equal(data.title, "Monitor Gamer LG - Mercado Libre");
  });

  it("si la página trae precio, no se toca el título", () => {
    const html = page(
      "Temu",
      `<meta property="product:price:amount" content="100"><meta property="product:price:currency" content="USD">`,
    );
    const data = parseProductHtml(html, "https://www.temu.com/ar/goods.html?goods_id=1");
    assert.equal(data.title, "Temu");
  });
});
