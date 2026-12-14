import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyMatch, extractModelCodes, extractSpecs } from "./similarity";

describe("extractSpecs", () => {
  it("lee tamaño, frecuencia, resolución y almacenamiento en distintos formatos", () => {
    const s = extractSpecs('Monitor 27 pulgadas 165Hz FHD');
    assert.deepEqual([...s.sizes], [27]);
    assert.deepEqual([...s.refresh], [165]);
    assert.deepEqual([...s.resolution], ["fhd"]);
    assert.deepEqual([...extractSpecs("Sceptre 27-inch 1080p").sizes], [27]);
    assert.deepEqual([...extractSpecs('Monitor 24" 4K UHD').resolution], ["4k"]);
    assert.deepEqual([...extractSpecs("Notebook 16GB 1TB").storage].sort(), ["1000gb", "16gb"]);
  });
});

describe("extractModelCodes", () => {
  it("toma códigos con letras y números y los deja compactos", () => {
    assert.deepEqual(extractModelCodes("Monitor Sceptre E275B-FW180T 27 180Hz"), ["e275bfw180t"]);
  });
  it("no confunde especificaciones ni estándares con códigos de modelo", () => {
    assert.deepEqual(extractModelCodes("Monitor 165Hz 1080p HDMI2.1 USB3 16GB"), []);
  });
});

describe("classifyMatch (títulos reales de Google Shopping Argentina)", () => {
  const original = "Monitor Sceptre 27 pulgadas 165Hz DisplayPort";

  it("descarta otra frecuencia (240 Hz y 180 Hz vs 165 Hz)", () => {
    assert.equal(classifyMatch(original, "Monitor Gamer Sceptre 27 Pulgadas Ips 240hz HDMI Negro"), null);
    assert.equal(classifyMatch(original, "Monitor Gamer Sceptre E275b-fw180t 27 180hz"), null);
  });
  it("descarta un modelo de otro tamaño", () => {
    assert.equal(classifyMatch(original, "Monitor Sceptre C248B-FW180 24 pulgadas curvo"), null);
  });
  it("descarta un título que casi no se parece", () => {
    assert.equal(classifyMatch(original, "Monitor Curvo Para Videojuegos Sceptre Negro"), null);
  });
  it("acepta como 'similar' la misma línea sin especificaciones en conflicto", () => {
    assert.equal(classifyMatch(original, "Monitor Uhd Sceptre 4k Ips de 27 Pulgadas"), "similar");
  });
  it("marca 'exact' cuando casi todo coincide, aunque cambie el orden o la unidad", () => {
    assert.equal(classifyMatch(original, "Sceptre Monitor 27-inch 165Hz DisplayPort Gaming"), "exact");
  });
});

describe("classifyMatch con código de modelo", () => {
  const original = "Monitor Gamer Sceptre E275B-FW180T 27 180Hz";
  it("mismo código = exact (aunque cambie el resto del título)", () => {
    assert.equal(classifyMatch(original, "Sceptre E275B-FW180T monitor 27 pulgadas"), "exact");
  });
  it("mismo código escrito con espacio o sin guion = exact", () => {
    assert.equal(classifyMatch(original, "Monitor Sceptre E275BFW180T 27 180hz"), "exact");
  });
  it("otro modelo de la misma línea con buen parecido = similar", () => {
    assert.equal(classifyMatch(original, "Monitor Gamer Sceptre E275W-FW180 27 180Hz"), "similar");
  });
  it("otro modelo con especificaciones distintas = descartado", () => {
    assert.equal(classifyMatch(original, "Monitor Sceptre E275W-FW165 27 pulgadas 165Hz"), null);
  });
  it("almacenamiento distinto = descartado", () => {
    assert.equal(classifyMatch("Celular Samsung Galaxy A55 128GB", "Celular Samsung Galaxy A55 256GB"), null);
    assert.equal(classifyMatch("Celular Samsung Galaxy A55 128GB", "Samsung Galaxy A55 5G 128GB celular"), "exact");
  });
});
