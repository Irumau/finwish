// Compila todo para servirlo desde UNA sola dirección: gastos en "/", wishlist en "/wishlist" y la API en "/api/v1".
// Uso: pnpm build:deploy
import { execSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
// Rutas del mismo sitio: el build no necesita saber en qué dirección va a quedar publicado
const web = { ...process.env, VITE_API_URL: "/api/v1", VITE_EXPENSES_URL: "/", VITE_WISHLIST_URL: "/wishlist" };
const run = (command, env = process.env) => execSync(command, { cwd: root, stdio: "inherit", env });

run("pnpm --filter @finwish/api --filter @finwish/worker build");
run("pnpm --filter @finwish/expenses-web exec vite build", web);
run("pnpm --filter @finwish/wishlist-web exec vite build --base=/wishlist/", web);

rmSync(`${root}/deploy/web`, { recursive: true, force: true });
cpSync(`${root}/apps/expenses-web/dist`, `${root}/deploy/web/expenses`, { recursive: true });
cpSync(`${root}/apps/wishlist-web/dist`, `${root}/deploy/web/wishlist`, { recursive: true });
