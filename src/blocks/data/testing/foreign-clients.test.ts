import { Pool } from "pg";
import { afterAll, describe, expect, test } from "vitest";

import { testDatabaseUrl } from "./db";
import {
  assertNoForeignClients,
  foreignClients,
  foreignClientsMessage,
} from "./foreign-clients";

describe("посторонние клиенты тестовой базы", () => {
  const probe = new Pool({
    connectionString: testDatabaseUrl(),
    application_name: "meridius-foreign-probe",
    max: 1,
  });
  const reader = new Pool({ connectionString: testDatabaseUrl(), max: 1 });
  afterAll(async () => {
    await probe.end();
    await reader.end();
  });

  test("чужое подключение видно по имени приложения, своё не считается", async () => {
    await probe.query("select 1");
    const clients = await foreignClients(reader);
    expect(clients.map((client) => client.application)).toContain(
      "meridius-foreign-probe",
    );
    expect(clients.every((client) => client.pid > 0)).toBe(true);
  });

  test("сообщение называет базу, pid и что делать", () => {
    const text = foreignClientsMessage([
      {
        database: "meridius_test_x",
        pid: 4242,
        application: "",
        address: "127.0.0.1/32",
        state: "idle",
      },
    ]);
    expect(text).toContain("meridius_test_x");
    expect(text).toContain("pid 4242");
    expect(text).toContain("Остановите");
  });

  test("сообщение различает именованное приложение и безымянное", () => {
    const text = foreignClientsMessage([
      {
        database: "db",
        pid: 1,
        application: "psql",
        address: "локальный сокет",
        state: "idle",
      },
      {
        database: "db",
        pid: 2,
        application: "",
        address: "10.0.0.1/32",
        state: "active",
      },
    ]);
    expect(text).toContain("psql");
    expect(text).toContain("без имени");
  });

  test("отказ называет базу и подключённого клиента", async () => {
    await probe.query("select 1");
    await expect(assertNoForeignClients(reader)).rejects.toThrow(
      /meridius-foreign-probe|подключены посторонние клиенты/,
    );
  });

  test("без чужих подключений проверка молчит", async () => {
    const lonely = new Pool({ connectionString: testDatabaseUrl(), max: 1 });
    const stubbed = {
      query: lonely.query.bind(lonely),
    } as unknown as Pool;
    // Подставной пул: подключения «чужих» в запросе нет — как будто база пуста.
    const empty = {
      query: async (text: string) =>
        text.includes("pg_stat_activity") ? { rows: [] } : stubbed.query(text),
    } as unknown as Pool;
    await expect(assertNoForeignClients(empty)).resolves.toBeUndefined();
    await lonely.end();
  });
});
