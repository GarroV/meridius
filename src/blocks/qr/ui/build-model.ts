// Загрузка данных для экранов QR. Справочник берётся только через публичный вход
// блока `catalog`: в таблицы блок qr не ходит (контракт блоков, docs/furca/plan.md).
import { findStoreInScope, listStations } from "@/blocks/catalog";
import type { Scope } from "@/blocks/auth/scope";
import { storeLocale } from "@/blocks/core/store-locale";

import { stationQrSvg } from "../svg";
import type { QrScreenModel } from "./model";
import { qrCodeHref, qrHref, type StationRef } from "./view";

/**
 * Что о запросе знает страница и не должен узнавать сам слой.
 *
 * Три факта едут вместе, потому что все три — про ОДИН запрос, и ни один из них слою
 * не добыть: адрес площадки и базовый путь приходят из окружения (D045), язык
 * устройства — из заголовка. Раньше они стояли позиционными аргументами, и третий
 * добавился бы четвёртым — то есть зовущий передавал бы `""` ради того, чтобы
 * добраться до языка.
 */
export interface QrRequest {
  /** Область видимости вошедшего (D145): чужая пиццерия не находится. */
  readonly scope: Scope;
  /** Адрес, который попадёт внутрь кода наклейки (`https://host`). */
  readonly origin: string;
  /** Базовый путь площадки: продукт бывает опубликован не на корне адреса (D045). */
  readonly basePath?: string;
  /**
   * Заголовок `Accept-Language` запроса — язык УСТРОЙСТВА, а не ответ на вопрос о
   * языке. Решает его `core/store-locale.ts`: у известной пиццерии язык её, и это
   * звено не срабатывает вовсе. Оно нужно там, где пиццерии нет (выбор пиццерии) и
   * на случай, если правило языка однажды поменяется, — тогда меняться будет одно
   * место, а не это плюс наклейка.
   */
  readonly acceptLanguage?: string | null;
}

/** Что показывает полноэкранный QR планшета. Неизвестная станция — `null`. */
export async function buildScreenModel(
  ref: StationRef,
  request: QrRequest,
): Promise<QrScreenModel | null> {
  const { origin, basePath = "" } = request;
  const found = await findStoreInScope(ref.storeId, request.scope);
  if (found === null) return null;

  const station = (await listStations(ref.storeId)).find(
    (candidate) => candidate.id === ref.stationId,
  );
  if (station === undefined) return null;

  return {
    stationName: station.name,
    storeName: found.store.name,
    // Тот же вопрос и тот же ответчик, что у печатного листа: планшет и наклейка
    // одной станции обязаны говорить на одном языке.
    locale: storeLocale(request.acceptLanguage, found.countryLocale),
    code: station.code,
    svg: stationQrSvg(station.code, origin, basePath),
    codeHref: qrCodeHref(ref),
    backHref: qrHref({ storeId: ref.storeId, stationId: ref.stationId }),
  };
}
