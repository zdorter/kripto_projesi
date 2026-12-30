import type {
  PerformanceSummary,
  TradeRecord,
  TradeResultType,
  TradeSide,
} from "./trade-journal-types";
import {
  classifyResultFromNetPnl,
  grossPnlUsdt,
  netPnlUsdt,
  rMultiple,
  riskUsdt,
} from "./trade-journal-pnl";

export type PerformanceMode = "actual" | "simulated";

export interface PeriodBucket {
  period: string;
  count: number;
  netPnl: number;
  wins: number;
  losses: number;
}

export interface ExtendedPerformanceSummary extends PerformanceSummary {
  daily: PeriodBucket[];
  monthly: PeriodBucket[];
}

const RESOLVED_RESULTS = new Set<TradeResultType>([
  "WIN",
  "LOSS",
  "BREAK_EVEN",
]);

function actualNetPnl(t: TradeRecord): number | null {
  if (t.realizedPnl != null) {
    return t.realizedPnl;
  }
  if (t.exitPrice != null && t.status !== "DRAFT") {
    const gross = grossPnlUsdt(
      t.side,
      t.entryPrice,
      t.exitPrice,
      t.positionValue
    );
    return netPnlUsdt(gross, t.fees, t.funding);
  }
  return null;
}

function actualResultType(t: TradeRecord): TradeResultType | null {
  if (t.resultType) {
    return t.resultType;
  }
  const net = actualNetPnl(t);
  if (net == null) {
    return null;
  }
  return classifyResultFromNetPnl(net);
}

function simulatedNetPnl(t: TradeRecord): number | null {
  return t.simulatedPnl;
}

function simulatedResultType(t: TradeRecord): TradeResultType | null {
  return t.simulatedResultType;
}

function pickNet(
  t: TradeRecord,
  mode: PerformanceMode
): number | null {
  return mode === "actual" ? actualNetPnl(t) : simulatedNetPnl(t);
}

function pickResult(
  t: TradeRecord,
  mode: PerformanceMode
): TradeResultType | null {
  return mode === "actual"
    ? actualResultType(t)
    : simulatedResultType(t);
}

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function computePerformance(
  trades: readonly TradeRecord[],
  mode: PerformanceMode
): ExtendedPerformanceSummary {
  let winCount = 0;
  let lossCount = 0;
  let breakEvenCount = 0;
  let unknownCount = 0;
  let ambiguousCount = 0;
  let unresolvedCount = 0;
  let winRateDenom = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let netSum = 0;
  const wins: number[] = [];
  const losses: number[] = [];
  const rValues: number[] = [];
  const bySymbol: Record<string, { count: number; netPnl: number }> = {};
  const bySide: Record<TradeSide, { count: number; netPnl: number }> = {
    LONG: { count: 0, netPnl: 0 },
    SHORT: { count: 0, netPnl: 0 },
  };
  const dailyMap = new Map<string, PeriodBucket>();
  const monthlyMap = new Map<string, PeriodBucket>();

  for (const t of trades) {
    const net = pickNet(t, mode);
    const result = pickResult(t, mode);
    if (net != null) {
      netSum += net;
      if (net > 0) {
        grossProfit += net;
        if (result === "WIN") {
          wins.push(net);
        }
      } else if (net < 0) {
        grossLoss += net;
        if (result === "LOSS") {
          losses.push(net);
        }
      }
    }

    if (result === "WIN") {
      winCount++;
    } else if (result === "LOSS") {
      lossCount++;
    } else if (result === "BREAK_EVEN") {
      breakEvenCount++;
    } else if (result === "AMBIGUOUS") {
      ambiguousCount++;
    } else if (result === "UNRESOLVED") {
      unresolvedCount++;
    } else if (result === "UNKNOWN" || result == null) {
      unknownCount++;
    }

    if (result && RESOLVED_RESULTS.has(result)) {
      winRateDenom++;
    }

    if (t.stopLoss != null) {
      const risk = riskUsdt(
        t.side,
        t.entryPrice,
        t.stopLoss,
        t.positionValue
      );
      if (net != null) {
        const r = rMultiple(net, risk);
        if (r != null) {
          rValues.push(r);
        }
      }
    }

    const sym = t.symbol;
    if (!bySymbol[sym]) {
      bySymbol[sym] = { count: 0, netPnl: 0 };
    }
    bySymbol[sym]!.count++;
    if (net != null) {
      bySymbol[sym]!.netPnl += net;
    }

    bySide[t.side].count++;
    if (net != null) {
      bySide[t.side].netPnl += net;
    }

    const dk = dayKey(t.entryDatetime);
    const mk = monthKey(t.entryDatetime);
    for (const [key, map] of [
      [dk, dailyMap],
      [mk, monthlyMap],
    ] as const) {
      let b = map.get(key);
      if (!b) {
        b = { period: key, count: 0, netPnl: 0, wins: 0, losses: 0 };
        map.set(key, b);
      }
      b.count++;
      if (net != null) {
        b.netPnl += net;
      }
      if (result === "WIN") {
        b.wins++;
      }
      if (result === "LOSS") {
        b.losses++;
      }
    }
  }

  const winRate =
    winRateDenom > 0 ? winCount / winRateDenom : null;
  const lossRate =
    winRateDenom > 0 ? lossCount / winRateDenom : null;
  const avgWin =
    wins.length > 0
      ? wins.reduce((a, b) => a + b, 0) / wins.length
      : null;
  const avgLoss =
    losses.length > 0
      ? losses.reduce((a, b) => a + b, 0) / losses.length
      : null;
  const avgR =
    rValues.length > 0
      ? rValues.reduce((a, b) => a + b, 0) / rValues.length
      : null;
  const profitFactor =
    grossLoss < 0
      ? grossProfit / Math.abs(grossLoss)
      : grossProfit > 0
        ? null
        : null;

  const modeLabel =
    mode === "actual" ? "Gerçekleşen" : "Simüle (TP/SL analizi)";

  return {
    totalTrades: trades.length,
    winCount,
    lossCount,
    breakEvenCount,
    unknownCount,
    ambiguousCount,
    unresolvedCount,
    winRate,
    winRateDenominator: winRateDenom,
    winRateExplanation: `${modeLabel}: Win Rate = WIN / (WIN + LOSS + BREAK_EVEN); payda ${winRateDenom} işlem.`,
    lossRate,
    grossProfit,
    grossLoss,
    netPnlActual:
      mode === "actual"
        ? netSum
        : trades.reduce((s, t) => s + (actualNetPnl(t) ?? 0), 0),
    netPnlSimulated:
      mode === "simulated"
        ? netSum
        : trades.reduce((s, t) => s + (simulatedNetPnl(t) ?? 0), 0),
    avgWin,
    avgLoss,
    avgR,
    profitFactor,
    bySymbol,
    bySide,
    daily: [...dailyMap.values()].sort((a, b) =>
      a.period.localeCompare(b.period)
    ),
    monthly: [...monthlyMap.values()].sort((a, b) =>
      a.period.localeCompare(b.period)
    ),
  };
}

export function mergePerformanceBoth(
  trades: readonly TradeRecord[]
): {
  actual: ExtendedPerformanceSummary;
  simulated: ExtendedPerformanceSummary;
} {
  return {
    actual: computePerformance(trades, "actual"),
    simulated: computePerformance(trades, "simulated"),
  };
}
