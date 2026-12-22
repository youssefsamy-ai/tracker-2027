import { afterEach, describe, expect, it } from "vitest";
import { addDays, daysBetween, daysInMonth, formatDate, localDate, startOfWeek, yearStatus } from "@/lib/dates";

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});

describe("calendar dates", () => {
  it.each(["Africa/Cairo", "Pacific/Kiritimati", "Pacific/Pago_Pago", "America/New_York"])("never shift in %s", (tz) => {
    process.env.TZ = tz;
    expect(localDate(new Date(2027, 0, 1, 0, 0, 1))).toBe("2027-01-01");
    expect(localDate(new Date(2027, 11, 31, 23, 59, 59))).toBe("2027-12-31");
    expect(formatDate("2027-01-01")).toBe("1 January 2027");
    // Walk the whole year, across every daylight-saving change.
    let date = "2027-01-01";
    const seen = new Set<string>();
    while (date <= "2027-12-31") {
      seen.add(date);
      date = addDays(date, 1);
    }
    expect(seen.size).toBe(365);
    expect(date).toBe("2028-01-01");
  });

  it("counts days and months", () => {
    expect(daysBetween("2027-02-28", "2027-03-01")).toBe(1);
    expect(daysBetween("2027-01-02", "2027-01-01")).toBe(-1);
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
  });

  it("respects the week-start setting", () => {
    // 1 January 2027 is a Friday.
    expect(startOfWeek("2027-01-01", 1)).toBe("2026-12-28");
    expect(startOfWeek("2027-01-01", 0)).toBe("2026-12-27");
    expect(startOfWeek("2027-01-01", 6)).toBe("2026-12-26");
    expect(startOfWeek("2027-01-04", 1)).toBe("2027-01-04");
  });

  it("knows whether the year has started", () => {
    expect(yearStatus("2026-12-22", 2027)).toEqual({ phase: "before", daysUntil: 10, total: 365 });
    expect(yearStatus("2027-01-01", 2027)).toEqual({ phase: "during", dayNumber: 1, total: 365 });
    expect(yearStatus("2027-12-31", 2027)).toEqual({ phase: "during", dayNumber: 365, total: 365 });
    expect(yearStatus("2028-01-01", 2027)).toEqual({ phase: "after", total: 365 });
  });
});
