import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Semaphore } from "./semaphore";

describe("Semaphore", () => {
  it("nunca deja correr más tareas que el máximo", async () => {
    const sem = new Semaphore(2);
    let running = 0;
    let peak = 0;
    const task = async () => {
      const release = await sem.acquire();
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 10));
      running--;
      release();
    };
    await Promise.all(Array.from({ length: 8 }, task));
    assert.equal(peak, 2);
  });
  it("liberar dos veces no regala lugares de más", async () => {
    const sem = new Semaphore(1);
    const release = await sem.acquire();
    release();
    release();
    let running = 0;
    let peak = 0;
    await Promise.all(
      [1, 2, 3].map(async () => {
        const r = await sem.acquire();
        running++;
        peak = Math.max(peak, running);
        await new Promise((res) => setTimeout(res, 5));
        running--;
        r();
      }),
    );
    assert.equal(peak, 1);
  });
});
