/** Limita cuántas tareas corren a la vez (el navegador es pesado: unas pocas páginas en paralelo). */
export class Semaphore {
  private free: number;
  private readonly waiting: Array<() => void> = [];

  constructor(max: number) {
    this.free = Math.max(1, max);
  }

  /** Espera un lugar; devuelve la función que lo libera (llamarla una sola vez, en `finally`). */
  async acquire(): Promise<() => void> {
    if (this.free > 0) this.free--;
    else await new Promise<void>((resolve) => this.waiting.push(resolve));
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const next = this.waiting.shift();
      if (next) next(); // el lugar pasa directo al siguiente en la fila
      else this.free++;
    };
  }
}
