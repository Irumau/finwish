import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { listen, readMailbox, wakeHelper } from "./wake";

const URL = "https://eager-cat-12345.upstash.io";
const TOKEN = "AbCdEf0123456789AbCdEf0123456789==";
const mailbox = { url: URL, token: TOKEN };
const answer = (result: unknown, status = 200) => new Response(JSON.stringify({ result }), { status });

describe("buzón del ayudante", () => {
  it("acepta los datos como los da Upstash, con o sin comillas", () => {
    assert.deepEqual(readMailbox({ UPSTASH_REDIS_REST_URL: `"${URL}/"`, UPSTASH_REDIS_REST_TOKEN: ` "${TOKEN}" ` }), { mailbox, problem: null });
    assert.deepEqual(readMailbox({}), { mailbox: null, problem: null });
  });
  it("rechaza otras direcciones y dice qué falta sin mostrar la clave", () => {
    for (const url of ["http://eager-cat-12345.upstash.io", "https://malo.com", "https://a.upstash.io.malo.com", "https://malo.com/x.upstash.io"]) {
      const { mailbox: got, problem } = readMailbox({ UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: TOKEN });
      assert.equal(got, null, url);
      assert.ok(problem && !problem.includes(TOKEN));
    }
    assert.match(String(readMailbox({ UPSTASH_REDIS_REST_URL: URL }).problem), /TOKEN/);
  });
  it("deja solo una marca, con la clave en el encabezado", async () => {
    let sent: { url: string; init: RequestInit } | undefined;
    const ok = (async (url: string, init: RequestInit) => { sent = { url, init }; return answer("OK"); }) as unknown as typeof fetch;
    assert.equal(await wakeHelper(mailbox, ok), null);
    assert.equal(sent!.url, URL);
    assert.equal((sent!.init.headers as Record<string, string>).authorization, `Bearer ${TOKEN}`);
    const [name, key, , ex] = JSON.parse(String(sent!.init.body)) as string[];
    assert.deepEqual([name, key, ex], ["SET", "finwish:wake", "EX"]);
  });
  it("si falla explica por qué, sin la dirección ni la clave", async () => {
    const reasons = [
      await wakeHelper(mailbox, (async () => answer(null, 401)) as typeof fetch),
      await wakeHelper(mailbox, (async () => answer(null, 429)) as typeof fetch),
      await wakeHelper(mailbox, (async () => { throw new Error(`${URL} ${TOKEN}`); }) as typeof fetch),
    ];
    assert.match(reasons[0]!, /clave/);
    assert.match(reasons[1]!, /429/);
    for (const reason of reasons) assert.ok(reason && !reason.includes(TOKEN) && !reason.includes(URL));
  });
  it("despierta solo cuando hay una marca", async () => {
    const stop = new AbortController();
    const answers = [null, "2026-12-24T21:00:00Z", null];
    let wakes = 0;
    const status: boolean[] = [];
    const request = (async () => {
      if (answers.length === 1) stop.abort();
      return answer(answers.shift());
    }) as unknown as typeof fetch;
    await listen(mailbox, { wake: () => wakes++, status: (value) => status.push(value) }, stop.signal, request, 1);
    assert.equal(wakes, 1);
    assert.deepEqual(status, [true]);
  });
  it("avisa cuando se queda sin conexión y cuando vuelve", async () => {
    const stop = new AbortController();
    const status: boolean[] = [];
    let calls = 0;
    const request = (async () => {
      if (++calls <= 3) throw new Error("red");
      return answer(null);
    }) as unknown as typeof fetch;
    await listen(mailbox, { wake: () => {}, status: (value) => { status.push(value); if (value) stop.abort(); } }, stop.signal, request, 1);
    assert.deepEqual(status, [false, true]);
  });
});
