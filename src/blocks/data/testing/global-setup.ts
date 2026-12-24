// Готовит тестовую базу один раз на прогон: создаёт её, если нет, сносит схему
// и накатывает миграции с нуля. Заодно это постоянная проверка требования
// «миграции применяются на пустую базу»: каждый прогон начинается с пустой.
import { Pool } from "pg";

import { applyMigrations } from "../migrator";
import { ensureDatabase, unreachableDatabase } from "./admin";
import { testDatabaseUrl } from "./db";
import { foreignClients, foreignClientsMessage } from "./foreign-clients";

export default async function setup(): Promise<void> {
  const url = new URL(testDatabaseUrl());
  await ensureDatabase(url);

  const pool = new Pool({ connectionString: url.toString() });
  try {
    const clients = await foreignClients(pool);
    if (clients.length > 0) {
      // Не `unreachableDatabase`: база доступна, она занята — и подсказка там другая.
      throw new Error(
        foreignClientsMessage(
          decodeURIComponent(url.pathname.slice(1)),
          clients,
        ),
        { cause: { foreignClients: true } },
      );
    }
    await pool.query("drop schema if exists public cascade");
    await pool.query("create schema public");
    await pool.query("drop schema if exists drizzle cascade");
    await applyMigrations(pool);
  } catch (cause) {
    if (isForeignClientsFailure(cause)) throw cause;
    throw unreachableDatabase(url, cause);
  } finally {
    await pool.end();
  }
}

function isForeignClientsFailure(error: unknown): boolean {
  return (
    error instanceof Error &&
    typeof error.cause === "object" &&
    error.cause !== null &&
    "foreignClients" in error.cause
  );
}
