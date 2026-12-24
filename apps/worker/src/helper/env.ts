// Se importa ANTES que nada: apunta la base a producción. De .env.production toma DATABASE_URL y el buzón;
// el resto de la configuración no hace falta acá. Nunca imprime la dirección: lleva la contraseña.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { readMailbox } from "./wake";

const FILE = "../../.env.production"; // relativa a apps/worker, donde corre el comando

function readFile(): Record<string, string | undefined> {
  try {
    return parseEnv(readFileSync(FILE, "utf8").replace(/^\uFEFF/, "")); // el Bloc de notas puede agregar esa marca
  } catch {
    throw new Error("Falta el archivo .env.production en la raíz del proyecto, con DATABASE_URL=<la conexión de Neon>");
  }
}

function productionDatabase(): string {
  const address = (readFile().DATABASE_URL ?? "").trim();
  let host: string;
  try {
    host = new URL(address).hostname;
  } catch {
    throw new Error("DATABASE_URL de .env.production está vacía o no es una dirección válida");
  }
  if (["localhost", "127.0.0.1", "[::1]"].includes(host) && process.env.HELPER_ALLOW_LOCAL !== "1") {
    throw new Error("DATABASE_URL de .env.production apunta a tu PC, no a la base de producción");
  }
  // Es lo que ya hace hoy la librería con "require"; escrito así no muestra su aviso cada vez
  return address.replace(/([?&]sslmode=)(?:require|prefer|verify-ca)\b/, "$1verify-full");
}

try {
  process.env.DATABASE_URL = productionDatabase();
} catch (error) {
  console.error(`[ayudante] ${(error as Error).message}`);
  process.exit(1);
}

/** Buzón por el que avisa el servidor, o null si todavía no se configuró. */
export function helperMailbox() {
  const { mailbox, problem } = readMailbox(readFile());
  if (problem) console.warn(`[ayudante] ${problem} (en .env.production)`);
  return mailbox;
}
