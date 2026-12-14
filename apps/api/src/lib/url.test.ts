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

  it("Shein: deja slug + ID de producto y descarta todo el seguimiento", () => {
    const long =
      "https://arg.shein.com/Men-s-Summer-Versatile-Fashion-Contrast-Color-Minimalist-English-Letter-Print-Crew-Neck-Loose-Short-Sleeve-T-Shirt-p-494505280.html?imgRatio=3-4&detailBusinessFrom=0-1_494505280%7C0-2&mallCode=1&pageListType=4";
    const clean = "https://arg.shein.com/Men-s-Summer-Versatile-Fashion-Contrast-Color-Minimalist-English-Letter-Print-Crew-Neck-Loose-Short-Sleeve-T-Shirt-p-494505280.html";
    assert.equal(normalizeUrl(long), clean);
    assert.equal(normalizeUrl(`${clean}?mallCode=2`), clean);
    assert.equal(normalizeUrl(clean.replace(".html", "-cat-1738.html")), clean);
  });

  it("Temu: se reduce a goods_id y conserva el país", () => {
    const shared =
      "https://www.temu.com/ar/goods.html?_bg_fs=1&goods_id=607477772959026&share_img=https%3A%2F%2Fimg.kwcdn.com%2Fx.jpg&refer_share_id=abc&locale_override=9~es~ARS";
    const clean = "https://www.temu.com/ar/goods.html?goods_id=607477772959026";
    assert.equal(normalizeUrl(shared), clean);
    assert.equal(normalizeUrl("https://www.temu.com/ar/camisa-larga-g-607477772959026.html?top_gallery_url=x"), clean);
    assert.equal(normalizeUrl(clean), clean);
  });

  it("Shein y Temu: un enlace sin ID reconocible sigue la regla general (no se rompe)", () => {
    assert.equal(normalizeUrl("https://www.temu.com/ar/"), "https://www.temu.com/ar");
    assert.equal(normalizeUrl("https://arg.shein.com/"), "https://arg.shein.com/");
  });

  it("Shein: un enlace de recomendaciones con decenas de parámetros queda en slug + ID", () => {
    const raw =
      "https://arg.shein.com/Bonvoyette-Elegant-Women-s-Square-Neck-Shell-Pattern-Backless-Dress-Cover-Up-For-Vacation-p-580192397.html?imgRatio=3-4&detailBusinessFrom=0-1_580192397%7C0-2&src_identifier=on%3DCATEGORY_RECOMMEND_COMPONENT%60cn%3DCATEGORY_RECOMMEND_COMPONENT_1%60hz%3D-%60jc%3DitemPicking_003147526%60ps%3D2_2_3&src_module=all&src_tab_page_id=page_home1797284077671&mallCode=1&pageListType=4";
    assert.equal(
      normalizeUrl(raw),
      "https://arg.shein.com/Bonvoyette-Elegant-Women-s-Square-Neck-Shell-Pattern-Backless-Dress-Cover-Up-For-Vacation-p-580192397.html",
    );
  });
});
