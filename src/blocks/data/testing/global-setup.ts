// Готовит тестовую базу один раз на прогон: создаёт её, если нет, сносит схему
// и накатывает миграции с нуля. Заодно это постоянная проверка требования
// «миграции применяются на пустую базу»: каждый прогон начинается с пустой.
import { Pool } from "pg";

import { applyMigrations } from "../migrator";
import { ensureDatabase, unreachableDatabase } from "./admin";
import { testDatabaseUrl } from "./db";
import { assertNoForeignClients } from "./foreign-clients";

export default async function setup(): Promise<void> {
  const url = new URL(testDatabaseUrl());
  await ensureDatabase(url);

  // Раньше подготовки: она сносит схему, и чужое подключение превращает прогон в
  // десятки таймаутов без причины (#657). Отдельный пул и своё сообщение: базу
  // `ensureDatabase` уже открыл, так что это не «база недоступна».
  const guard = new Pool({ connectionString: url.toString() });
  try {
    await assertNoForeignClients(guard);
  } finally {
    await guard.end();
  }

  const pool = new Pool({ connectionString: url.toString() });
  try {
    await pool.query("drop schema if exists public cascade");
    await pool.query("create schema public");
    await pool.query("drop schema if exists drizzle cascade");
    await applyMigrations(pool);
  } catch (cause) {
    throw unreachableDatabase(url, cause);
  } finally {
    await pool.end();
  }
}
