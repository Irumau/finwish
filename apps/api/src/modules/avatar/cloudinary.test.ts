import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deleteAvatar, parseCloudinaryUrl, signParams, uploadAvatar } from "./cloudinary";

const account = { cloud: "DemoNube", key: "1234", secret: "abcd" };
const photo = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

describe("Cloudinary", () => {
  it("lee CLOUDINARY_URL y descarta la que quedó sin completar", () => {
    assert.deepEqual(parseCloudinaryUrl(" cloudinary://1234:abcd@DemoNube "), account);
    assert.deepEqual(parseCloudinaryUrl("CLOUDINARY_URL=cloudinary://1234:abcd@DemoNube"), account);
    for (const bad of ["", "cloudinary://<your_api_key>:<your_api_secret>@DemoNube", "https://1234:abcd@DemoNube", "cloudinary://1234:abcd@malo.com/x"]) {
      assert.equal(parseCloudinaryUrl(bad), null, bad);
    }
  });
  it("firma igual que el ejemplo de su documentación", () => {
    assert.equal(signParams({ timestamp: "1315060510" }, "abcd"), "a21ad0f63beb4de2e5575204b79ab90bffb02c10");
    const several = { timestamp: "1315060510", public_id: "sample_image", eager: "w_400,h_300,c_pad|w_260,h_200,c_crop" };
    assert.equal(signParams(several, "abcd"), "bfd09f95f331f558cbd1320e67aa8d488770583e");
  });
  it("sube con un id al azar, sin mandar el secreto", async () => {
    let sent: { url: string; form: FormData } | undefined;
    const ok = (async (url: string, init: RequestInit) => {
      sent = { url, form: init.body as FormData };
      // La dirección que devuelve no importa: no se usa
      return new Response(JSON.stringify({ public_id: sent.form.get("public_id"), version: 17, format: "webp", secure_url: "https://malo.com/x.svg" }));
    }) as unknown as typeof fetch;
    const saved = await uploadAvatar(account, photo, ok);
    assert.equal(sent!.url, "https://api.cloudinary.com/v1_1/DemoNube/image/upload");
    assert.equal(saved.url, `https://res.cloudinary.com/DemoNube/image/upload/v17/${saved.publicId}.webp`);
    assert.match(saved.publicId, /^finwish\/avatars\/[0-9a-f-]{36}$/);
    const fields = Object.fromEntries([...sent!.form.entries()].filter(([, value]) => typeof value === "string")) as Record<string, string>;
    assert.ok(!Object.values(fields).includes("abcd"));
    assert.equal(fields.asset_folder, "finwish/avatars");
    const { signature, api_key: _key, ...signed } = fields;
    assert.equal(signature, signParams(signed, "abcd"));
  });
  it("si la respuesta no es la esperada, borra la foto y dice qué vino, sin valores", async () => {
    for (const body of [{ public_id: "otra", version: 1, signature: "firma-secreta" }, { status: "pending" }, { version: "../x" }]) {
      const calls: string[] = [];
      const odd = (async (url: string) => {
        calls.push(url.split("/").pop()!);
        return new Response(JSON.stringify(body));
      }) as unknown as typeof fetch;
      await assert.rejects(uploadAvatar(account, photo, odd), (error: Error) => /inesperado/.test(error.message) && !error.message.includes("firma-secreta"));
      assert.deepEqual(calls, ["upload", "destroy"]);
    }
  });
  it("si falla, el error no lleva la clave", async () => {
    for (const request of [async () => new Response("abcd 1234", { status: 401 }), async () => { throw new Error("abcd"); }]) {
      await assert.rejects(deleteAvatar(account, "finwish/avatars/x", request as unknown as typeof fetch), (error: Error) => !error.message.includes("abcd"));
    }
  });
});
