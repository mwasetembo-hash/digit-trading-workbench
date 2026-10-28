import { describe, expect, it } from "vitest";
import { analyzeRegime, rsi, ticksToCandles } from "./regime-engine";

const up = Array.from({ length: 60 }, (_, i) => 100 + i * 0.1 + (i % 3 === 0 ? -0.05 : 0));
const down = up.map((p) => 200 - p);

describe("regime engine", () => {
  it("waits with too little history", () => {
    expect(analyzeRegime(up.slice(0, 10))).toBeNull();
  });
  it("votes up in an uptrend and down in a downtrend", () => {
    expect(analyzeRegime(up)?.side).toBe(0);
    expect(analyzeRegime(down)?.side).toBe(1);
  });
  it("gives no side on a flat market", () => {
    expect(analyzeRegime(Array(60).fill(100))?.side).toBeNull();
    expect(rsi(Array(60).fill(100))).toBe(50);
  });
  it("builds candles of 5 ticks", () => {
    const c = ticksToCandles([1, 3, 2, 5, 4, 9], 5, 1000);
    expect(c).toEqual([{ time: 995, open: 1, close: 4, high: 5, low: 1 }]);
  });
});
