import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashUrl, normalizeUrl } from "./url";

describe("normalizeUrl: Amazon", () => {
  const canonical = "https://www.amazon.com/dp/B0CHHSFMRL";
  it("deja solo /dp/ASIN (el enlace real de la prueba, con idioma y seguimiento)", () => {
    const raw =
      "https://www.amazon.com/-/es/Sceptre-pulgadas-DisplayPort-Altavoces-integrados/dp/B0CHHSFMRL/?_encoding=UTF8&pd_rd_w=txTe3&content-id=amzn1.sym.aa1335cb&pf_rd_p=aa1335cb&pf_rd_r=30P4C79KF6583Q0KBRWY&pd_rd_wg=zYxPo&pd_rd_r=9d61e29b&ref_=pd_hp_d_r_btf_dealz_dotda&th=1";
    assert.equal(normalizeUrl(raw), canonical);
  });
  it("distintas formas del mismo producto dan la misma URL y el mismo hash", () => {
    const variants = [
      "https://www.amazon.com/dp/B0CHHSFMRL",
      "http://www.amazon.com/Algun-Titulo/dp/b0chhsfmrl?psc=1&ref=sr_1_3",
      "https://www.amazon.com/gp/product/B0CHHSFMRL/ref=ppx_yo_dt_b_asin_title?ie=UTF8",
    ];
    const hashes = new Set(variants.map((v) => hashUrl(normalizeUrl(v))));
    assert.equal(hashes.size, 1);
    assert.equal(normalizeUrl(variants[0]!), canonical);
  });
  it("conserva el país: amazon.com y amazon.com.mx son tiendas distintas", () => {
    assert.equal(normalizeUrl("https://www.amazon.com.mx/x/dp/B0CHHSFMRL?tag=a"), "https://www.amazon.com.mx/dp/B0CHHSFMRL");
  });
  it("una URL de Amazon sin ASIN (búsqueda, portada) sigue la regla general", () => {
    assert.equal(normalizeUrl("https://www.amazon.com/s?k=monitor&ref=nb_sb_noss"), "https://www.amazon.com/s?k=monitor");
  });
});

describe("normalizeUrl: otras tiendas", () => {
  it("Mercado Libre: descarta el query completo", () => {
    assert.equal(
      normalizeUrl("https://articulo.mercadolibre.com.ar/MLA-1234567-monitor-sceptre-_JM?searchVariation=1&position=2&tracking_id=abc#polycard"),
      "https://articulo.mercadolibre.com.ar/MLA-1234567-monitor-sceptre-_JM",
    );
  });
  it("AliExpress: deja /item/<id>.html en www", () => {
    assert.equal(
      normalizeUrl("https://es.aliexpress.com/item/1005006543210987.html?spm=a2g0o.productlist&gatewayAdapt=glo2esp"),
      "https://www.aliexpress.com/item/1005006543210987.html",
    );
  });
  it("tienda genérica: quita seguimiento, ordena, quita '/' final y credenciales, pero conserva la variante", () => {
    assert.equal(
      normalizeUrl("https://user:pass@tienda.com/productos/zapatilla/?utm_source=x&variant=123&fbclid=1&color=rojo#reviews"),
      "https://tienda.com/productos/zapatilla?color=rojo&variant=123",
    );
  });
  it("rechaza protocolos que no son http/https", () => {
    assert.throws(() => normalizeUrl("javascript:alert(1)"));
    assert.throws(() => normalizeUrl("file:///etc/passwd"));
  });
});
