import vm from "node:vm";
import { FetchError } from "./safe-fetch";

const script = new vm.Script("run()");

/**
 * Corre algo que no espera (leer el HTML de una página) y lo corta si se pasa de tiempo. Las páginas las elige
 * cualquier usuario: una armada a propósito, con miles de etiquetas anidadas, dejaría el worker trabado varios minutos.
 * `vm` acá no aísla nada: se usa solo porque es lo único que interrumpe código en marcha.
 */
export function withTimeLimit<T>(run: () => T, ms = 15_000): T {
  try {
    return script.runInNewContext({ run }, { timeout: ms }) as T;
  } catch (error) {
    if ((error as { code?: string }).code === "ERR_SCRIPT_EXECUTION_TIMEOUT") {
      throw new FetchError("La página es demasiado compleja para leerla", "content");
    }
    if (error instanceof RangeError) throw new FetchError("La página tiene una estructura que no se puede leer", "content");
    throw error;
  }
}
