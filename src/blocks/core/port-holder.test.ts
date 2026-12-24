// Сторож порта в `scripts/up` (#651): занятый порт называется до сборки, вместе с pid.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { join } from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { repositoryRoot } from "./repo-copy";

const ROOT = repositoryRoot();
const HOLDER = join(ROOT, "scripts", "port-holder");
const hasLsof = spawnSync("lsof", ["-v"]).error === undefined;

let server: Server | undefined;

afterEach(() => {
  server?.close();
  server = undefined;
});

async function listen(): Promise<number> {
  const created = createServer();
  server = created;
  await new Promise<void>((resolve) => created.listen(0, "127.0.0.1", resolve));
  const address = created.address();
  if (address === null || typeof address === "string") {
    throw new Error("сервер не занял порт");
  }
  return address.port;
}

function holder(port: number): { status: number; output: string } {
  const result = spawnSync("bash", [HOLDER, String(port)], {
    encoding: "utf8",
  });
  return { status: result.status ?? -1, output: result.stdout };
}

describe.skipIf(!hasLsof)("scripts/port-holder", () => {
  test("занятый порт: код 0 и pid слушающего процесса", async () => {
    const port = await listen();
    const { status, output } = holder(port);
    expect(status).toBe(0);
    expect(output).toContain(`pid ${String(process.pid)},`);
  });

  test("свободный порт: код 1", async () => {
    const port = await listen();
    server?.close();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(holder(port).status).toBe(1);
  });

  test("не число вместо порта — отказ, а не «свободен»", () => {
    const result = spawnSync("bash", [HOLDER, "abc"], { encoding: "utf8" });
    expect(result.status).toBe(64);
  });
});

describe("scripts/up: порт проверяется до сборки", () => {
  test("проверка стоит раньше сборки и не зависит от режима подготовки", () => {
    const code = readFileSync(join(ROOT, "scripts", "up"), "utf8")
      .split("\n")
      .filter((line) => !/^\s*#/.test(line))
      .join("\n");
    const check = code.indexOf("scripts/port-holder");
    const build = code.indexOf("next build");
    expect(check, "проверка порта не вызывается").toBeGreaterThan(-1);
    expect(check).toBeLessThan(build);
    // В режиме подготовки сервер не стартует, порт ему не нужен.
    expect(code.slice(Math.max(0, check - 120), check)).toContain(
      'NO_START" = 0',
    );
  });

  test("об успехе не сообщается словами «Продукт поднят» до запуска сервера", () => {
    const code = readFileSync(join(ROOT, "scripts", "up"), "utf8")
      .split("\n")
      .filter((line) => !/^\s*#/.test(line))
      .join("\n");
    expect(code).not.toContain("Продукт поднят");
  });
});
