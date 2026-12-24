// Сборка модели листа и экрана планшета на настоящих данных: справочник читается
// теми же запросами, что и в работе. Ошибка здесь не падает, а тихо печатает наклейку
// с чужим кодом — самый дорогой вид ошибки в этом блоке.
import { randomUUID } from "node:crypto";

import { afterAll, describe, expect, test, vi } from "vitest";

import { createCountry, createStation, createStore } from "@/blocks/catalog";
import { closeTestDb } from "@/blocks/data/testing/db";
import { WHOLE_NETWORK, type Scope } from "@/blocks/auth/scope";
import { getDb } from "@/blocks/data";

import { buildScreenModel } from "./build-model";

afterAll(closeTestDb);

const ORIGIN = "http://localhost:3160";
const TIMEZONE = "Asia/Almaty";

interface Fixture {
  countryId: string;
  countryName: string;
  storeName: string;
  storeId: string;
  otherStoreId: string;
  /** Станции в порядке заведения — намеренно не по алфавиту. */
  stations: { id: string; name: string }[];
}

/** Пиццерия с тремя станциями. */
async function fixture(): Promise<Fixture> {
  const suffix = randomUUID().slice(0, 8);
  const countryName = `Страна ${suffix}`;
  const countryId = await createCountry({ name: countryName, locale: "ru" });
  const storeName = `Пиццерия ${suffix}`;
  const storeId = await createStore({
    countryId,
    name: storeName,
    timezone: TIMEZONE,
  });

  const otherStoreId = await createStore({
    countryId,
    name: `Соседняя ${suffix}`,
    timezone: TIMEZONE,
  });

  // Заводятся не по алфавиту: список обязан прийти отсортированным, а не как повезёт.
  const names = [`Упаковка ${suffix}`, `Касса ${suffix}`, `Кухня ${suffix}`];
  const created: { id: string; name: string }[] = [];
  for (const name of names) {
    const station = await createStation({ storeId, name });
    created.push({ id: station.id, name });
  }

  return {
    countryId,
    countryName,
    storeName,
    storeId,
    otherStoreId,
    stations: created,
  };
}

describe("что показывает экран планшета", () => {
  test("станция, пиццерия, её код и адрес опроса", async () => {
    const data = await fixture();
    const station = data.stations[0];
    if (station === undefined) throw new Error("станция не завелась");

    const model = await buildScreenModel(
      { storeId: data.storeId, stationId: station.id },
      { origin: ORIGIN, scope: WHOLE_NETWORK },
    );

    expect(model?.storeName).toBe(data.storeName);
    expect(model?.stationName).toBe(station.name);
    expect(model?.svg).toMatch(/^<svg /);
    expect(model?.codeHref).toContain(station.id);
    expect(model?.backHref).toContain(data.storeId);
  });

  test("станции нет в этой пиццерии — экрана нет, а не чужой код", async () => {
    const data = await fixture();
    const alien = await createStation({
      storeId: data.otherStoreId,
      name: `Чужая ${randomUUID().slice(0, 6)}`,
    });

    const model = await buildScreenModel(
      { storeId: data.storeId, stationId: alien.id },
      { origin: ORIGIN, scope: WHOLE_NETWORK },
    );

    expect(model).toBeNull();
  });
});

/** Область партнёра, которому видны только эти страны (D145). */
function partnerOf(...countryIds: string[]): Scope {
  return { kind: "countries", countryIds: new Set(countryIds) };
}

async function emptyCountry(): Promise<string> {
  return createCountry({
    name: `Пустая ${randomUUID().slice(0, 8)}`,
    locale: "ru",
  });
}

describe("чужая пиццерия не находится (D145)", () => {
  test("партнёр своей страны видит экран планшета своей станции", async () => {
    const data = await fixture();
    const station = data.stations[0];
    if (station === undefined) throw new Error("станция не завелась");

    const model = await buildScreenModel(
      { storeId: data.storeId, stationId: station.id },
      { origin: ORIGIN, scope: partnerOf(data.countryId) },
    );

    expect(model?.storeName).toBe(data.storeName);
  });

  test("партнёр другой страны не получает экрана планшета", async () => {
    const data = await fixture();
    const station = data.stations[0];
    if (station === undefined) throw new Error("станция не завелась");

    const model = await buildScreenModel(
      { storeId: data.storeId, stationId: station.id },
      { origin: ORIGIN, scope: partnerOf(await emptyCountry()) },
    );

    expect(model).toBeNull();
  });
});

/**
 * Сколько запросов уходит в базу за время `run`. Считается на пуле: через него идёт
 * каждый запрос вне транзакции, а модели экранов QR транзакций не открывают.
 */
/** Та часть пула, что нужна счёту: драйвер тесту не импортируется (границы модулей). */
interface QueryPool {
  query(...args: unknown[]): unknown;
}

async function countQueries(run: () => Promise<unknown>): Promise<number> {
  getDb();
  const pool = (globalThis as { meridiusPool?: QueryPool }).meridiusPool;
  if (pool === undefined) throw new Error("пул базы не поднялся");
  const spy = vi.spyOn(pool, "query");
  try {
    await run();
    return spy.mock.calls.length;
  } finally {
    spy.mockRestore();
  }
}

// T347: поиск пиццерии обходил страны запросом на каждую. Проверяется не время (оно
// зависит от машины), а причина: число запросов не зависит от числа стран.
describe("число запросов не растёт с числом стран сети (T347)", () => {
  test("экран планшета: выдуманная и настоящая пиццерия", async () => {
    const data = await fixture();
    const station = data.stations[0];
    if (station === undefined) throw new Error("станция не завелась");
    const request = { origin: ORIGIN, scope: WHOLE_NETWORK };
    const open = async (): Promise<void> => {
      await buildScreenModel(
        { storeId: randomUUID(), stationId: randomUUID() },
        request,
      );
      await buildScreenModel(
        { storeId: data.storeId, stationId: station.id },
        request,
      );
    };

    const before = await countQueries(open);
    for (let index = 0; index < 3; index += 1) await emptyCountry();
    const after = await countQueries(open);

    expect(after).toBe(before);
  });
});
