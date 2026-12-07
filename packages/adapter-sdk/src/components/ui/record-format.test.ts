import { describe, expect, test } from "bun:test";
import { clockDuration, roughDuration, shortStamp } from "./record-format";

const settings = { timeZone: "UTC", clock: "24h" as const };
const now = new Date("2026-11-28T14:00:00Z");

describe("record times", () => {
  test("near days are named, others dated", () => {
    expect(shortStamp("2026-11-28T05:09:12Z", settings, now)).toBe(
      "Today 05:09",
    );
    expect(shortStamp("2026-11-27T23:00:00Z", settings, now)).toBe(
      "Yesterday 23:00",
    );
    expect(shortStamp("2026-11-29T00:30:00Z", settings, now)).toBe(
      "Tomorrow 00:30",
    );
    expect(shortStamp("2026-03-02T07:00:00Z", settings, now)).toBe(
      "2 Mar 07:00",
    );
  });

  test("another year is written out", () => {
    expect(shortStamp("2025-03-02T07:00:00Z", settings, now)).toBe(
      "2 Mar 2025 07:00",
    );
  });

  test("the day follows the reader's time zone", () => {
    expect(
      shortStamp(
        "2026-11-27T23:30:00Z",
        { timeZone: "Europe/Warsaw", clock: "24h" },
        now,
      ),
    ).toBe("Today 00:30");
  });

  test("seconds show where runs are inspected", () => {
    expect(shortStamp("2026-11-28T05:09:12Z", settings, now, true)).toBe(
      "Today 05:09:12",
    );
  });

  test("durations read as hours, minutes and seconds", () => {
    expect(clockDuration(3_723_000)).toBe("01:02:03");
    expect(clockDuration(900)).toBe("00:00:01");
    expect(clockDuration(null)).toBe("-");
  });
});

describe("rough durations", () => {
  test("use the unit that fits", () => {
    expect(roughDuration(45_000)).toBe("45 s");
    expect(roughDuration(182_000)).toBe("3 min");
    expect(roughDuration(3_900_000)).toBe("1 h 5 min");
  });
});
