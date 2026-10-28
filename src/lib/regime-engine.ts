// Browser-safe market regime + swarm consensus engine (ported from Mwaseli12 HybridStrategyEngine).
// Probabilities are historical estimates, not guarantees.

export type Regime = "BULLISH_TREND" | "BEARISH_TREND" | "HIGH_VOLATILITY" | "SQUEEZE" | "RANGING";

export const REGIME_LABEL: Record<Regime, string> = {
  BULLISH_TREND: "Bullish strong trend",
  BEARISH_TREND: "Bearish strong trend",
  HIGH_VOLATILITY: "High volatility / expansion",
  SQUEEZE: "Volatility squeeze",
  RANGING: "Consolidation / range",
};

export function ema(values: number[], period: number): number {
  if (!values.length) return 0;
  const k = 2 / (period + 1);
  let e = values[0]!;
  for (let i = 1; i < values.length; i++) e = values[i]! * k + e * (1 - k);
  return e;
}

export function rsi(values: number[], period = 14): number {
  if (values.length <= period) return 50;
  let gain = 0;
  let loss = 0;
  const s = values.slice(-(period + 1));
  for (let i = 1; i < s.length; i++) {
    const d = s[i]! - s[i - 1]!;
    if (d > 0) gain += d;
    else loss -= d;
  }
  if (loss === 0) return gain === 0 ? 50 : 100;
  return 100 - 100 / (1 + gain / loss);
}

export function tickMomentum(values: number[], window = 20) {
  const s = values.slice(-window);
  let ups = 0, downs = 0, run = 0, maxUp = 0, maxDown = 0;
  for (let i = 1; i < s.length; i++) {
    const d = s[i]! - s[i - 1]!;
    if (d > 0) { ups++; run = run > 0 ? run + 1 : 1; maxUp = Math.max(maxUp, run); }
    else if (d < 0) { downs++; run = run < 0 ? run - 1 : -1; maxDown = Math.max(maxDown, -run); }
  }
  return { ups, downs, maxUp, maxDown };
}

export interface Vote { name: string; side: 0 | 1 | null; detail: string }
export interface RegimeReport {
  regime: Regime;
  emaFast: number;
  emaSlow: number;
  rsi: number;
  votes: Vote[];
  side: 0 | 1 | null; // 0 = up/Higher, 1 = down/Lower
  agree: number;
  confidence: number;
}

export function analyzeRegime(prices: number[]): RegimeReport | null {
  if (prices.length < 30) return null;
  const fast = ema(prices, 9);
  const slow = ema(prices, 21);
  const r = rsi(prices, 14);
  const m = tickMomentum(prices);
  const spread = slow === 0 ? 0 : Math.abs(fast - slow) / Math.abs(slow);

  let regime: Regime;
  if (fast > slow && r >= 50 && r <= 70 && m.maxUp >= 2) regime = "BULLISH_TREND";
  else if (fast < slow && r >= 30 && r <= 50 && m.maxDown >= 2) regime = "BEARISH_TREND";
  else if (r > 72 || r < 28) regime = "HIGH_VOLATILITY";
  else if (spread < 0.00003) regime = "SQUEEZE";
  else regime = "RANGING";

  const votes: Vote[] = [
    { name: "EMA 9/21", side: fast > slow ? 0 : fast < slow ? 1 : null, detail: `${fast.toFixed(3)} / ${slow.toFixed(3)}` },
    { name: "RSI 14", side: r > 55 ? 0 : r < 45 ? 1 : null, detail: r.toFixed(1) },
    { name: "Tick momentum", side: m.ups > m.downs + 2 ? 0 : m.downs > m.ups + 2 ? 1 : null, detail: `${m.ups}↑ ${m.downs}↓` },
    { name: "Streak", side: m.maxUp >= 3 && m.maxUp > m.maxDown ? 0 : m.maxDown >= 3 && m.maxDown > m.maxUp ? 1 : null, detail: `${m.maxUp}↑ ${m.maxDown}↓` },
    { name: "Regime", side: regime === "BULLISH_TREND" ? 0 : regime === "BEARISH_TREND" ? 1 : null, detail: REGIME_LABEL[regime] },
  ];
  const up = votes.filter((v) => v.side === 0).length;
  const down = votes.filter((v) => v.side === 1).length;
  const side = up >= 3 && up > down ? 0 : down >= 3 && down > up ? 1 : null;
  const agree = Math.max(up, down);
  return { regime, emaFast: fast, emaSlow: slow, rsi: r, votes, side, agree, confidence: Math.round((agree / votes.length) * 100) };
}

export interface Candle { time: number; open: number; high: number; low: number; close: number }

/** Group ticks into fixed-size candles. Times are synthetic increasing seconds. */
export function ticksToCandles(prices: number[], size = 5, now = Math.floor(Date.now() / 1000)): Candle[] {
  const out: Candle[] = [];
  const n = Math.floor(prices.length / size);
  for (let i = 0; i < n; i++) {
    const s = prices.slice(i * size, i * size + size);
    out.push({ time: now - (n - i) * size, open: s[0]!, close: s[s.length - 1]!, high: Math.max(...s), low: Math.min(...s) });
  }
  return out;
}
