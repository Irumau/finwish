// Aplica las migraciones pendientes. Lo usa el arranque en producción (deploy/start.mjs), donde no está drizzle-kit;
// en desarrollo se sigue usando `pnpm db:migrate`. Las dos comparten el mismo registro de lo ya aplicado.
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "@finwish/database";

await migrate(db, { migrationsFolder: process.env.MIGRATIONS_DIR ?? "../../packages/database/migrations" });
await pool.end();
console.log("[migrate] base al día");
