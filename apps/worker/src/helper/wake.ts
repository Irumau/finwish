/**
 * Aviso al ayudante de la PC. El servidor no puede entrar a esa computadora, así que los dos usan un buzón: una base
 * mínima en Upstash que se consulta por HTTPS. El servidor deja una marca y el ayudante, que la mira cada pocos segundos,
 * despierta. La marca es solo la hora: ni enlaces ni datos de nadie. Y no se pierde si la PC estaba apagada.
 *
 * (Antes se usaba ntfy.sh, pero cuenta los avisos por dirección IP y la de Render gratis es compartida: respondía 429.)
 */
export type Mailbox = { url: string; token: string };

const KEY = "finwish:wake";
const DAY_SECONDS = 86_400;

/** Lee la configuración con los nombres que da Upstash. `problem` dice qué está mal, sin mostrar la clave. */
export function readMailbox(source: Record<string, string | undefined>): { mailbox: Mailbox | null; problem: string | null } {
  const clean = (value: string | undefined) => (value ?? "").trim().replace(/^"(.*)"$/, "$1"); // Upstash los da entre comillas
  const url = clean(source.UPSTASH_REDIS_REST_URL).replace(/\/$/, "");
  const token = clean(source.UPSTASH_REDIS_REST_TOKEN);
  if (!url && !token) return { mailbox: null, problem: null };
  if (!/^https:\/\/[a-z0-9-]+\.upstash\.io$/.test(url)) return { mailbox: null, problem: "UPSTASH_REDIS_REST_URL no es válida: tiene que ser https://….upstash.io" };
  if (!/^[A-Za-z0-9_=-]{20,}$/.test(token)) return { mailbox: null, problem: "UPSTASH_REDIS_REST_TOKEN falta o está mal copiado" };
  return { mailbox: { url, token }, problem: null };
}

/** Manda un comando. Los errores nunca llevan la dirección ni la clave. */
async function command(mailbox: Mailbox, args: (string | number)[], request: typeof fetch, stop?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(8_000);
  let response: Response;
  try {
    response = await request(mailbox.url, {
      method: "POST",
      headers: { authorization: `Bearer ${mailbox.token}`, "content-type": "application/json" },
      body: JSON.stringify(args),
      signal: stop ? AbortSignal.any([stop, timeout]) : timeout,
    });
  } catch {
    throw new Error("no se pudo conectar con el buzón");
  }
  if (response.status === 401 || response.status === 403) throw new Error("el buzón rechazó la clave (UPSTASH_REDIS_REST_TOKEN)");
  if (!response.ok) throw new Error(`el buzón respondió ${response.status}`);
  return ((await response.json().catch(() => null)) as { result?: unknown } | null)?.result ?? null;
}

/** Devuelve null si el aviso quedó en el buzón, o el motivo por el que no. */
export async function wakeHelper(mailbox: Mailbox, request: typeof fetch = fetch): Promise<string | null> {
  try {
    await command(mailbox, ["SET", KEY, new Date().toISOString(), "EX", DAY_SECONDS], request);
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

/** Una consulta cada 8 s son unas 325.000 por mes con la PC siempre prendida: entra en las 500.000 del plan gratis. */
export const LOOK_EVERY_MS = 8_000;

/** Mira el buzón hasta que se corte `stop`. Avisa cuando hay algo y cuando se pierde o recupera la conexión. */
export async function listen(
  mailbox: Mailbox,
  on: { wake: () => void; status: (connected: boolean, problem: string | null) => void },
  stop: AbortSignal,
  request: typeof fetch = fetch,
  everyMs = LOOK_EVERY_MS,
): Promise<void> {
  let failures = 0;
  let connected: boolean | null = null;
  while (!stop.aborted) {
    try {
      // Leer y borrar en un solo paso: si llega otro aviso justo después, queda para la próxima
      const mark = await command(mailbox, ["GETDEL", KEY], request, stop);
      failures = 0;
      if (connected !== true) on.status(true, null);
      connected = true;
      if (mark !== null) on.wake();
    } catch (error) {
      if (stop.aborted) return;
      failures++;
      if (failures >= 3 && connected !== false) {
        connected = false;
        on.status(false, (error as Error).message);
      }
    }
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(wait);
        stop.removeEventListener("abort", done);
        resolve();
      };
      const wait = setTimeout(done, everyMs * Math.min(2 ** failures, 8)); // si falla, cada vez más espaciado
      stop.addEventListener("abort", done, { once: true });
    });
  }
}
