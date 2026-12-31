import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { checkStamp } from "./design-stamp";

const REFERENCE = path.resolve(
  import.meta.dirname,
  "../../../docs/furca/design/reference",
);

/** Копии из GarroV/forma: в первой строке штамп с sha256 содержимого ниже неё. */
const STAMPED = ["dodo-ds.css", "domain.css"] as const;

const sha = (body: string) =>
  createHash("sha256").update(body, "utf8").digest("hex");

describe("штамп копий дизайн-системы из forma", () => {
  it.each(STAMPED)("%s не правили на месте", (name) => {
    const problem = checkStamp(
      readFileSync(path.join(REFERENCE, name), "utf8"),
      name,
    );
    expect(problem).toBeNull();
  });

  it("краснеет на копии, правленной после штамповки, и называет путь обновления", () => {
    const body = "a { color: red; }\n";
    const stamped = `/* forma dodo/core/x.css sha256:${sha(body)} — не править здесь */\n`;

    expect(checkStamp(stamped + body, "x.css")).toBeNull();

    const problem = checkStamp(stamped + body.replace("red", "blue"), "x.css");
    expect(problem).toContain("x.css");
    expect(problem).toContain("forma/tools/spread.py --apply");
  });

  it("краснеет на копии без штампа", () => {
    expect(checkStamp("a { color: red; }\n", "x.css")).toContain("нет штампа");
  });
});
