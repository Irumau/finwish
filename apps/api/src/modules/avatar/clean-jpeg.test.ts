import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gunzipSync } from "node:zlib";
import { cleanJpeg } from "./clean-jpeg";

// Fotos lisas de verdad, comprimidas para que entren acá
const open = (text: string) => gunzipSync(Buffer.from(text, "base64"));
const photo = open("H4sIAAAAAAAC//t/4/8DBgEvN083BkZGBgZGIGT4f5vBmSHA3MbNxijAzdEtKjQgvuJEU0VeXsXX9TsnnvhPHAAawhgaFVWRWfG6qen1f/LAAQZBDiYGJgZmRiUGJkFGZkHG/0cYRMFORQHMQGERAXRRBqCoGCMjumpGsGpBTNW3GHiYGYH2MAsy2DNM4L3CMApGwSgYBaNgBAL5/zcBZyFStR4HAAA=");
const progressive = open("H4sIAAAAAAAC//t/4/8DBgEvN083BkZGBgZGIGT4f5vBmSHA3MbNxijAzdEtKjQgvuJEU0VeXsXX9TsnnvhPHAAawhgaFVWRWfG6qen1f/LAIQZBDiYGJgZmRiUGJkFGZkHG/0cYRMFORQFMIGFGLMK3GHiYGRmYBJgFgJ5rTGAYBaNgxAJmYC4REUDPJAeAmYQDmHUYWZkY2EEqBNFVLACrYGZktGdkkMejggmhAqctbPZQW3C7w14RqAKacRmYgTIC/xlG4SgchaNwFI5IiL9WEiBYKwkQqJVAKtj/3wQArd4sTw4LAAA=");
const small = open("H4sIAAAAAAAC//t/4/8DBgEvN083BkZGBgZGIGT4f5vBmSHA3MbNxijAzdEtKjQgvuJEU0VeXsXX9TsnnvhPHAAawhgaFVWRWfG6qen1f/LAAQZBDgYHBgdmRiUGJkFGZkHG/0cYRMFORQHMQGERAXRRBqCoGCMjumpGsGpBTNW3GHiYGYH2MAsy2DNM4L3CgBXI/78JAGekB4A2AQAA");

const CODE = "<script>alert(1)</script><?php system($_GET[0]); ?>";
/** Parte con texto adentro: FE es un comentario; E1, los metadatos. */
const segment = (marker: number, text: string) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(text.length + 2, 2);
  return Buffer.concat([head, Buffer.from(text)]);
};
const inject = (extra: Buffer) => Buffer.concat([photo.subarray(0, 2), extra, photo.subarray(2)]);

describe("cleanJpeg", () => {
  it("deja pasar una foto normal o progresiva", () => {
    for (const file of [photo, progressive]) {
      const clean = cleanJpeg(file);
      assert.ok(clean);
      assert.deepEqual(cleanJpeg(clean), clean);
    }
  });
  it("saca el código escondido en comentarios, metadatos o después del final", () => {
    const expected = cleanJpeg(photo);
    for (const dirty of [inject(segment(0xfe, CODE)), inject(segment(0xe1, CODE)), Buffer.concat([photo, Buffer.from(CODE)]), Buffer.concat([photo, Buffer.from("PK\x03\x04")])]) {
      assert.deepEqual(cleanJpeg(dirty), expected);
    }
  });
  it("rechaza lo que no es una foto de la medida esperada", () => {
    const html = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(CODE)]);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
    const lie = Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0xff, 0xff, 0x3c]); // dice medir más de lo que mide
    for (const bad of [Buffer.alloc(0), html, svg, lie, small, photo.subarray(0, photo.length - 2), Buffer.from([0xff, 0xd8, 0xff, 0xd9])]) {
      assert.equal(cleanJpeg(bad), null);
    }
  });
});
