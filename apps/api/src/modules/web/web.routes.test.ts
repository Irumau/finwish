import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { contentPolicy } from "./web.routes";

describe("contentPolicy", () => {
  it("autoriza solo el script propio de la página, por su huella", () => {
    const code = "\n  var a = 1;\n";
    const policy = contentPolicy(`<head><script>${code}</script><script type="module" src="/assets/a.js"></script></head>`);
    const scripts = policy.split("; ").find((rule) => rule.startsWith("script-src"))!;
    assert.ok(scripts.includes(`'sha256-${createHash("sha256").update(code).digest("base64")}'`));
    assert.ok(!scripts.includes("unsafe"));
  });
  it("no deja embeber la página ni cambiar su base", () => {
    const policy = contentPolicy("");
    for (const rule of ["default-src 'none'", "frame-ancestors 'none'", "base-uri 'none'"]) assert.ok(policy.includes(rule));
  });
});
