import { Pool } from "pg";
import { afterAll, describe, expect, test } from "vitest";

import { testDatabaseUrl } from "./db";
import { foreignClients, foreignClientsMessage } from "./foreign-clients";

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
    const text = foreignClientsMessage("meridius_test_x", [
      { pid: 4242, application: "", address: "127.0.0.1/32", state: "idle" },
    ]);
    expect(text).toContain("meridius_test_x");
    expect(text).toContain("pid 4242");
    expect(text).toContain("Остановите");
  });
});
