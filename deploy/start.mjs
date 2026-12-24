// Arranque en producción: migra la base y levanta la API (que también sirve las webs) y el worker en el mismo servicio.
// Si uno de los dos se cae, se cierra todo y el alojamiento lo vuelve a levantar.
import { spawn } from "node:child_process";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const site = (process.env.PUBLIC_URL ?? process.env.RENDER_EXTERNAL_URL ?? "").replace(/\/$/, "");
if (!site) throw new Error("Falta PUBLIC_URL: la dirección pública del sitio (en Render se completa sola)");

const env = {
  ...process.env,
  NODE_ENV: "production",
  API_PORT: process.env.PORT ?? process.env.API_PORT ?? "3000",
  WEB_ORIGINS: process.env.WEB_ORIGINS ?? site,
  WEB_URL: process.env.WEB_URL ?? `${site}/wishlist`,
  WEB_DIST: `${root}/deploy/web`,
  MIGRATIONS_DIR: `${root}/packages/database/migrations`,
};
const launch = (app, file) =>
  spawn(process.execPath, ["--enable-source-maps", `dist/${file}.js`], { cwd: `${root}/apps/${app}`, env, stdio: "inherit" });

const migrated = await new Promise((resolve) => launch("api", "migrate").on("exit", resolve));
if (migrated !== 0) {
  console.error("[start] falló la migración: no se arranca con una base a medio actualizar");
  process.exit(1);
}

const children = [launch("api", "server"), launch("worker", "index")];
let closing = false;
let failed = false;
function close(signal) {
  if (closing) return;
  closing = true;
  for (const child of children) child.kill(signal);
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => close(signal));

let running = children.length;
for (const child of children) {
  child.on("exit", (code) => {
    if (!closing) {
      failed = true;
      console.error(`[start] un proceso terminó solo (código ${code}): se cierra todo`);
      close("SIGTERM");
    }
    if (--running === 0) process.exit(failed ? 1 : 0);
  });
}
