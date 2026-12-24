// Посторонние клиенты тестовой базы (#657).
//
// Подготовка базы сносит схему целиком. Если к ней в этот момент подключён чужой
// процесс (запущенный локально продукт, psql, соседний прогон), десятки тестов падают
// по таймауту 20 с, а сообщение не говорит про занятую базу: человек идёт искать ошибку
// в коде. Здесь клиенты перечисляются заранее, и прогон останавливается с причиной.
import type { Pool } from "pg";

export interface ForeignClient {
  readonly database: string;
  readonly pid: number;
  readonly application: string;
  readonly address: string;
  readonly state: string;
}

interface ClientRow {
  readonly database: string;
  readonly pid: number;
  readonly application_name: string;
  readonly client_addr: string;
  readonly state: string;
}

/** Подключения к базе пула, кроме самого пула. Служебные процессы сервера не считаются. */
export async function foreignClients(pool: Pool): Promise<ForeignClient[]> {
  const result = await pool.query<ClientRow>(
    `select datname as database, pid, application_name,
            coalesce(client_addr::text, 'локальный сокет') as client_addr,
            coalesce(state, '?') as state
       from pg_stat_activity
      where datname = current_database()
        and pid <> pg_backend_pid()
        and backend_type = 'client backend'
      order by pid`,
  );
  return result.rows.map((row) => ({
    database: row.database,
    pid: row.pid,
    application: row.application_name,
    address: row.client_addr,
    state: row.state,
  }));
}

/** Текст отказа: кто подключён и что с этим делать. */
export function foreignClientsMessage(
  clients: readonly ForeignClient[],
): string {
  const list = clients
    .map(
      (client) =>
        `  ${client.database}: pid ${String(client.pid)}, ${client.application || "без имени"}, ${client.address}, ${client.state}`,
    )
    .join("\n");
  return (
    `К тестовой базе подключены посторонние клиенты, а прогон сносит её схему:\n` +
    `${list}\n` +
    `Остановите их (локально запущенный продукт, psql, соседний прогон этой же копии) и повторите. ` +
    `Иначе тесты упадут по таймауту без указания причины.`
  );
}

/** Отказывает с понятной причиной, если к базе пула подключён кто-то ещё. */
export async function assertNoForeignClients(pool: Pool): Promise<void> {
  const clients = await foreignClients(pool);
  if (clients.length > 0) throw new Error(foreignClientsMessage(clients));
}
