/**
 * Aviso al ayudante de la PC. El servidor no puede entrar a esa computadora, así que los dos usan un canal de ntfy.sh:
 * el servidor deja un toque y el ayudante, que está escuchando, despierta. El mensaje es solo "1": ni enlaces ni datos
 * de nadie. El nombre del canal es la única clave; si alguien lo supiera, solo podría hacer que mire la base.
 */
const SERVER = "https://ntfy.sh";

/** El nombre viaja en la dirección: solo letras, números, "-" y "_", y largo, para que no se pueda adivinar. */
export const isTopic = (value: string) => /^[A-Za-z0-9_-]{24,64}$/.test(value);

/** Devuelve null si el aviso salió, o el motivo por el que no (sin el nombre del canal). */
export async function wakeHelper(topic: string, request: typeof fetch = fetch): Promise<string | null> {
  try {
    const response = await request(`${SERVER}/${topic}`, { method: "POST", body: "1", signal: AbortSignal.timeout(5_000) });
    await response.body?.cancel();
    return response.ok ? null : `ntfy respondió ${response.status}${response.status === 429 ? " (demasiados avisos desde esta red)" : ""}`;
  } catch {
    return "no se pudo conectar con ntfy";
  }
}

/** El servicio manda una señal de vida cada menos de un minuto: si no llega nada en este tiempo, la conexión murió. */
const SILENCE_MS = 150_000;

/** Escucha el canal hasta que se corte `stop`. Si se cae la conexión, vuelve a entrar y recupera los avisos perdidos. */
export async function listen(
  topic: string,
  on: { wake: () => void; status: (connected: boolean) => void },
  stop: AbortSignal,
  request: typeof fetch = fetch,
  retryMs = 5_000,
): Promise<void> {
  let since = String(Math.floor(Date.now() / 1000));
  let failures = 0;
  let connected: boolean | null = null;
  const report = (value: boolean) => {
    if (value !== connected) on.status(value);
    connected = value;
  };

  while (!stop.aborted) {
    const silence = new AbortController();
    let timer = setTimeout(() => silence.abort(), SILENCE_MS);
    try {
      const response = await request(`${SERVER}/${topic}/json?since=${since}`, { signal: AbortSignal.any([stop, silence.signal]) });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      const decoder = new TextDecoder();
      let buffer = "";
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        clearTimeout(timer);
        timer = setTimeout(() => silence.abort(), SILENCE_MS);
        report(true);
        failures = 0;
        buffer = (buffer + decoder.decode(chunk, { stream: true })).slice(-20_000);
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          let event: { event?: unknown; id?: unknown };
          try {
            event = JSON.parse(line) as typeof event;
          } catch {
            continue;
          }
          if (event.event !== "message") continue;
          if (typeof event.id === "string" && /^[A-Za-z0-9]{1,40}$/.test(event.id)) since = event.id;
          on.wake();
        }
      }
    } catch {
      /* se cortó: se vuelve a entrar abajo */
    } finally {
      clearTimeout(timer);
    }
    if (stop.aborted) return;
    failures++;
    if (failures > 1) report(false); // un corte suelto es normal; dos seguidos, no hay conexión
    await new Promise<void>((resolve) => {
      const wait = setTimeout(done, Math.min(retryMs * 2 ** (failures - 1), 60 * retryMs));
      function done() {
        clearTimeout(wait);
        stop.removeEventListener("abort", done);
        resolve();
      }
      stop.addEventListener("abort", done, { once: true });
    });
  }
}
