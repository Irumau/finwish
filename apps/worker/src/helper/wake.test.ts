import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTopic, listen, wakeHelper } from "./wake";

const TOPIC = "finwish-0123456789abcdef0123";
const line = (value: object) => `${JSON.stringify(value)}\n`;
const stream = (...chunks: string[]) =>
  new Response(new ReadableStream({ start(c) { for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk)); c.close(); } }));

describe("aviso al ayudante", () => {
  it("el canal tiene que ser largo y sin caracteres raros", () => {
    assert.equal(isTopic(TOPIC), true);
    for (const bad of ["", "finwish", "a".repeat(65), `${TOPIC}/json`, `${TOPIC}?x=1`]) assert.equal(isTopic(bad), false, bad);
  });
  it("el mensaje no lleva datos, y si el servicio falla lo dice", async () => {
    let sent: { url: string; body: unknown } | undefined;
    const ok = (async (url: string, init: RequestInit) => { sent = { url, body: init.body }; return new Response("{}"); }) as unknown as typeof fetch;
    assert.equal(await wakeHelper(TOPIC, ok), null);
    assert.deepEqual(sent, { url: `https://ntfy.sh/${TOPIC}`, body: "1" });
    assert.match(String(await wakeHelper(TOPIC, (async () => new Response("", { status: 429 })) as typeof fetch)), /429/);
    const failed = await wakeHelper(TOPIC, (async () => { throw new Error(`red ${TOPIC}`); }) as typeof fetch);
    assert.ok(failed && !failed.includes(TOPIC));
  });
  it("despierta con cada mensaje, aunque llegue partido, y al reconectar pide desde el último", async () => {
    const stop = new AbortController();
    const asked: string[] = [];
    let wakes = 0;
    const message = line({ event: "message", id: "abc123", message: "1" });
    const request = (async (url: string) => {
      asked.push(url);
      if (asked.length === 1) return stream(line({ event: "open" }), line({ event: "keepalive" }), "no es json\n", message.slice(0, 15), message.slice(15));
      stop.abort();
      return stream();
    }) as unknown as typeof fetch;
    await listen(TOPIC, { wake: () => wakes++, status: () => {} }, stop.signal, request, 1);
    assert.equal(wakes, 1);
    assert.ok(asked[1]!.endsWith("since=abc123"));
  });
  it("avisa cuando se queda sin conexión y cuando vuelve", async () => {
    const stop = new AbortController();
    const seen: boolean[] = [];
    let calls = 0;
    const request = (async () => {
      calls++;
      if (calls < 4) throw new Error("red");
      return stream(line({ event: "open" }));
    }) as unknown as typeof fetch;
    await listen(TOPIC, { wake: () => {}, status: (value) => { seen.push(value); if (value) stop.abort(); } }, stop.signal, request, 1);
    assert.deepEqual(seen, [false, true]);
  });
});
