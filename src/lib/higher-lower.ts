import { computeSignal } from "./deriv";

export const HIGHER_LOWER_OFFSET = 0.61;

/** Relative barriers keep their sign for both CALL and PUT. */
export function offsetBarrier(offset: number): string {
  if (!Number.isFinite(offset) || offset === 0)
    throw new Error("Enter a finite, non-zero barrier offset");
  return offset > 0 ? `+${offset}` : String(offset);
}

/** Historical expiry checks are an entry filter, not a predicted win probability. */
export function higherLowerEntry(prices: number[], offset: number, ticks: number, minimum = 60) {
  const wait = (note: string) => ({ side: null, confidence: 0, note });
  const horizon = Math.max(1, Math.round(ticks));
  if (!Number.isFinite(offset) || offset === 0 || !Number.isFinite(ticks) || ticks <= 0)
    return wait("Invalid barrier or duration");
  if (prices.length < Math.max(60, horizon + 30) || prices.some((p) => !Number.isFinite(p)))
    return wait("Collecting market history");
  const signal = computeSignal(prices);
  const side: 0 | 1 = signal.dir === "CALL" ? 0 : 1;
  const sample = prices.slice(-200);
  let hits = 0;
  const total = sample.length - horizon;
  for (let i = 0; i < total; i++) {
    const entry = sample[i];
    const exit = sample[i + horizon];
    if (entry === undefined || exit === undefined) continue;
    if (side === 0 ? exit > entry + offset : exit < entry + offset) hits++;
  }
  const historical = Math.round((hits / total) * 100);
  const confidence = Math.min(signal.confidence, historical);
  const note = `${side === 0 ? "Higher" : "Lower"} ${offsetBarrier(offset)} · ${historical}% historical expiry checks · ${signal.note}`;
  const last = prices.at(-1);
  const previous = prices.at(-4);
  const agrees =
    last !== undefined &&
    previous !== undefined &&
    (side === 0 ? last > previous : last < previous);
  return { side: agrees && confidence >= Math.max(60, minimum) ? side : null, confidence, note };
}
