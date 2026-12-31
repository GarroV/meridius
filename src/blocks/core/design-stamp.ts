import { createHash } from "node:crypto";

const STAMP = /^\/\* forma (\S+) sha256:([0-9a-f]{64}) .*\*\/$/;

const UPDATE_HINT =
  "обновить копией из GarroV/forma: forma/tools/spread.py --apply. " +
  "Если правка нужна продукту, она идёт в forma и приезжает сюда копией";

/**
 * Сверка копии файла из forma со штампом в первой строке.
 *
 * Штамп считается так же, как в `forma/tools/guard.py`: sha256 текста ниже первой
 * строки. Возвращает описание расхождения или `null`, если копия не тронута.
 * Расхождение не запрещено принципиально — продукт вправе уйти вперёд, — но тогда
 * правка обязана доехать до forma, поэтому сообщение называет именно этот путь.
 */
export function checkStamp(text: string, file: string): string | null {
  const newline = text.indexOf("\n");
  const first = newline === -1 ? text : text.slice(0, newline);
  const match = STAMP.exec(first.trim());
  const stamped = match?.[2];
  if (!stamped)
    return `${file}: нет штампа forma в первой строке — ${UPDATE_HINT}`;

  const actual = createHash("sha256")
    .update(text.slice(newline + 1), "utf8")
    .digest("hex");
  if (actual === stamped) return null;
  return `${file}: содержимое не сходится со штампом (в штампе ${stamped.slice(0, 12)}…, посчитано ${actual.slice(0, 12)}…) — ${UPDATE_HINT}`;
}
