// Модель экранов QR: то, что страница посчитала, а разметка только рисует.
// Разметка не ходит в справочник и не зовёт кодировщик — иначе печатный лист
// и экран планшета считали бы одно и то же по-разному.
import type { Locale } from "@/blocks/core/locale";

export interface QrStationView {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  /** Время выпуска кода — серверное, показывается рядом с кодом в таблице. */
  readonly codeIssuedAt: Date;
  /** Готовая картинка кода: `<svg>` одной строкой. */
  readonly svg: string;
  /** Адрес полноэкранного QR этой станции. */
  readonly screenHref: string;
}

/** Что показывает полноэкранный QR планшета. */
export interface QrScreenModel {
  readonly stationName: string;
  readonly storeName: string;
  /**
   * Язык пиццерии: планшет висит в ней, и подписи на нём читает сотрудник, а не тот,
   * кто однажды открыл экран из кабинета (T273, D122).
   */
  readonly locale: Locale;
  readonly code: string;
  readonly svg: string;
  /** Адрес, который планшет опрашивает, чтобы заметить перевыпуск кода. */
  readonly codeHref: string;
  /** Возврат на лист печати той же пиццерии. */
  readonly backHref: string;
}
