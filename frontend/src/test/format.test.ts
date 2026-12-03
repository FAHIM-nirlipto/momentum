import { describe, expect, it } from "vitest";
import { addDays, daysFromMask, hms, label, minuteToTime, minutes, mondayOf, timeToMinute } from "@/lib/format";
import { ApiError, errorMessage } from "@/lib/api";

describe("format helpers", () => {
  it("formats timers without drift-prone counters", () => {
    expect(hms(1500)).toBe("25:00");
    expect(hms(59)).toBe("00:59");
    expect(hms(3725)).toBe("1:02:05");
    expect(hms(-5)).toBe("00:00");
  });

  it("formats minutes kindly", () => {
    expect(minutes(0)).toBe("0 min");
    expect(minutes(40)).toBe("40 min");
    expect(minutes(60)).toBe("1 h");
    expect(minutes(95)).toBe("1 h 35 min");
  });

  it("round-trips local times", () => {
    expect(minuteToTime(545)).toBe("09:05");
    expect(timeToMinute("23:30")).toBe(1410);
    expect(minuteToTime(timeToMinute("07:15"))).toBe("07:15");
  });

  it("handles week maths on dates", () => {
    expect(mondayOf("2026-12-03")).toBe("2026-11-30");
    expect(mondayOf("2026-11-30")).toBe("2026-11-30");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("describes day masks (bit0 = Monday)", () => {
    expect(daysFromMask(127)).toBe("Every day");
    expect(daysFromMask(31)).toBe("Weekdays");
    expect(daysFromMask(0b10101)).toBe("Mon, Wed, Fri");
  });

  it("labels codes", () => {
    expect(label("LONG_TERM")).toBe("Long term");
    expect(label(null)).toBe("");
  });
});

describe("error messages", () => {
  it("shows field errors from the API", () => {
    const e = new ApiError(400, "VALIDATION_FAILED", "Some fields are invalid.", { startMinute: "overlaps another block" });
    expect(errorMessage(e)).toBe("Start minute overlaps another block");
  });

  it("never leaks server internals", () => {
    expect(errorMessage(new ApiError(500, "INTERNAL_ERROR", "NullPointerException at ..."))).toBe("Something went wrong. Please try again.");
    expect(errorMessage(new ApiError(0, "NETWORK", "x"))).toContain("Can't reach");
    expect(errorMessage(new ApiError(429, "RATE_LIMITED", "x"))).toContain("wait a minute");
  });
});
