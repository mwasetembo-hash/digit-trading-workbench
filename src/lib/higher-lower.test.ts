import { describe, expect, it } from "vitest";
import { HIGHER_LOWER_OFFSET, higherLowerEntry, offsetBarrier } from "./higher-lower";
import { offsetSettingsBatch } from "./paired-execution";

describe("Higher/Lower entry and barrier", () => {
  it("uses exact positive +0.61 for Higher and Lower", () => {
    expect(HIGHER_LOWER_OFFSET).toBe(0.61);
    expect(
      offsetSettingsBatch(["CALL", "PUT"], ["Higher", "Lower"], 5, "t", [
        offsetBarrier(HIGHER_LOWER_OFFSET),
      ]),
    ).toEqual([
      { ct: "CALL", barrier: "+0.61", label: "Higher +0.61", duration: 5, unit: "t" },
      { ct: "PUT", barrier: "+0.61", label: "Lower +0.61", duration: 5, unit: "t" },
    ]);
  });
  it("waits rather than entering a flat market", () => {
    expect(higherLowerEntry(Array(200).fill(100), 0.61, 5).side).toBeNull();
  });
  it("rejects Higher when expiry moves do not reach +0.61", () => {
    expect(
      higherLowerEntry(
        Array.from({ length: 200 }, (_, i) => 100 + i * 0.01),
        0.61,
        5,
      ).side,
    ).toBeNull();
  });
  it("accepts a qualifying uptrend which clears +0.61 at five ticks", () => {
    expect(
      higherLowerEntry(
        Array.from({ length: 200 }, (_, i) => 100 + i * 0.2),
        0.61,
        5,
      ).side,
    ).toBe(0);
  });
  it("accepts a qualifying downtrend with the same positive Lower barrier", () => {
    expect(
      higherLowerEntry(
        Array.from({ length: 200 }, (_, i) => 200 - i * 0.2),
        0.61,
        5,
      ).side,
    ).toBe(1);
  });
  it("waits for enough history and rejects invalid offsets", () => {
    expect(higherLowerEntry([100, 101], 0.61, 5).side).toBeNull();
    expect(() => offsetBarrier(NaN)).toThrow();
    expect(() => offsetBarrier(0)).toThrow();
  });
});
