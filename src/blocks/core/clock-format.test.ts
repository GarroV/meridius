import { describe, expect, it } from "vitest";

import { CLOCK } from "./clock-format";

function clock(locale: string, iso: string): string {
  return new Intl.DateTimeFormat(locale, { ...CLOCK, timeZone: "UTC" }).format(
    new Date(iso),
  );
}

describe("CLOCK", () => {
  it("пишет время круглыми сутками и на английском, и на русском", () => {
    expect(clock("en", "2026-11-11T09:15:00Z")).toBe("09:15");
    expect(clock("ru", "2026-11-11T09:15:00Z")).toBe("09:15");
  });

  it("полночь — «00:05», а не «24:05» и не «12:05 AM»", () => {
    expect(clock("en", "2026-11-11T00:05:00Z")).toBe("00:05");
  });

  it("после 12:00 не прибавляет «PM»", () => {
    expect(clock("en", "2026-11-11T21:40:00Z")).toBe("21:40");
  });
});
