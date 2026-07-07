import { describe, it, expect } from "vitest";
import {
  prorateRent,
  isPaymentLate,
  calculateLateFee,
} from "@/lib/leases/lease-service";

describe("prorateRent", () => {
  it("prorates a mid-month move-in (31-day month)", () => {
    // Move in on the 16th of a 31-day month => 16 days occupied (16..31)
    const result = prorateRent(3100, 16, 2026, 1); // January 2026, 31 days
    // daily = 100, 16 days => 1600
    expect(result).toBe(1600);
  });

  it("charges full rent for a move-in on the 1st", () => {
    expect(prorateRent(3000, 1, 2026, 4)).toBe(3000); // April, 30 days
  });

  it("handles February in a non-leap year", () => {
    // 28 days, move in on the 28th => 1 day
    const daily = 2800 / 28;
    expect(prorateRent(2800, 28, 2026, 2)).toBe(Math.round(daily * 100) / 100);
  });

  it("clamps an out-of-range move-in day", () => {
    // Day 40 in a 30-day month clamps to day 30 => 1 day occupied
    const daily = 3000 / 30;
    expect(prorateRent(3000, 40, 2026, 6)).toBe(Math.round(daily * 100) / 100);
  });
});

describe("isPaymentLate", () => {
  it("is not late within the grace period", () => {
    // due day 1, grace 5 => on or before the 6th is on time
    expect(isPaymentLate(1, 5, new Date(2026, 0, 6))).toBe(false);
  });

  it("is late after the grace period", () => {
    expect(isPaymentLate(1, 5, new Date(2026, 0, 7))).toBe(true);
  });
});

describe("calculateLateFee", () => {
  it("charges the flat fee when late", () => {
    expect(calculateLateFee(75, 1, 5, new Date(2026, 0, 10))).toBe(75);
  });

  it("charges nothing when on time", () => {
    expect(calculateLateFee(75, 1, 5, new Date(2026, 0, 3))).toBe(0);
  });
});
