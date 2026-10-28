import { useEffect, useMemo, useRef } from "react";
import { analyzeRegime, REGIME_LABEL, ticksToCandles, type Candle } from "@/lib/regime-engine";

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "gray";
}

function CandleChart({ candles }: { candles: Candle[] }) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<{ chart: { remove: () => void }; series: { setData: (d: unknown[]) => void } } | null>(null);

  useEffect(() => {
    let disposed = false;
    import("lightweight-charts").then((lc) => {
      if (disposed || !el.current) return;
      const chart = lc.createChart(el.current, {
        autoSize: true,
        layout: { background: { color: "transparent" }, textColor: cssVar("--muted-foreground") },
        grid: { vertLines: { visible: false }, horzLines: { visible: false } },
        timeScale: { timeVisible: true, secondsVisible: true },
      });
      const series = chart.addSeries(lc.CandlestickSeries, {
        upColor: cssVar("--primary"),
        downColor: cssVar("--destructive"),
        wickUpColor: cssVar("--primary"),
        wickDownColor: cssVar("--destructive"),
        borderVisible: false,
      });
      api.current = { chart, series: series as never };
    });
    return () => {
      disposed = true;
      api.current?.chart.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => {
    api.current?.series.setData(candles as never);
  }, [candles]);

  return <div ref={el} className="h-56 w-full" />;
}

export function RegimePanel({ prices, symbol }: { prices: number[]; symbol: string }) {
  const report = useMemo(() => analyzeRegime(prices), [prices]);
  const candles = useMemo(() => ticksToCandles(prices.slice(-300), 5), [prices]);
  return (
    <section className="glass rounded-sm p-4 lg:col-span-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
        <span className="text-primary">MARKET REGIME · AI SWARM · {symbol}</span>
        {report ? (
          <span>
            {REGIME_LABEL[report.regime]} · {report.agree}/5 agree ·{" "}
            <b className={report.side === 0 ? "text-primary" : report.side === 1 ? "text-destructive" : "text-muted-foreground"}>
              {report.side === 0 ? "UP" : report.side === 1 ? "DOWN" : "WAIT"}
            </b>
          </span>
        ) : (
          <span className="text-muted-foreground">Waiting for 30+ live ticks…</span>
        )}
      </div>
      <CandleChart candles={candles} />
      {report && (
        <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[11px] sm:grid-cols-5">
          {report.votes.map((v) => (
            <div key={v.name} className="rounded-sm border border-border p-1.5">
              <div className="text-muted-foreground">{v.name}</div>
              <div className={v.side === 0 ? "text-primary" : v.side === 1 ? "text-destructive" : ""}>
                {v.side === 0 ? "▲" : v.side === 1 ? "▼" : "•"} {v.detail}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
