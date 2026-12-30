import type { Candle } from "../wave/types";
import type {
  TpslAnalysisInput,
  TpslAnalysisResult,
  TradeResultType,
} from "./trade-journal-types";
import {
  classifyResultFromNetPnl,
  grossPnlUsdt,
  netPnlUsdt,
} from "./trade-journal-pnl";
import { fetchBinanceFuturesKlinesFrom } from "./trade-journal-binance";

const ONE_MINUTE_MS = 60_000;

function entryInCandle(entryMs: number, candle: Candle): boolean {
  return entryMs >= candle.time && entryMs < candle.time + ONE_MINUTE_MS;
}

function candleHitsLong(c: Candle, tp: number, sl: number): {
  tp: boolean;
  sl: boolean;
} {
  return { tp: c.high >= tp, sl: c.low <= sl };
}

function candleHitsShort(c: Candle, tp: number, sl: number): {
  tp: boolean;
  sl: boolean;
} {
  return { tp: c.low <= tp, sl: c.high >= sl };
}

export function analyzeTpslOnCandles(
  input: TpslAnalysisInput,
  candles: readonly Candle[]
): TpslAnalysisResult {
  const entryMs = Date.parse(input.entryDatetime);
  if (!Number.isFinite(entryMs)) {
    return fail("UNKNOWN", "Geçersiz entry zamanı");
  }
  const endMs = input.analysisEndMs ?? Date.now();
  const relevant = candles.filter(
    (c) => c.time + ONE_MINUTE_MS > entryMs && c.time <= endMs
  );
  if (relevant.length === 0) {
    return fail("UNKNOWN", "Yeterli mum verisi yok");
  }

  const entryCandle =
    relevant.find((c) => entryInCandle(entryMs, c)) ?? relevant[0]!;
  const entryValidationOk =
    input.entryPrice >= entryCandle.low && input.entryPrice <= entryCandle.high;

  if (!entryValidationOk) {
    return {
      analysisStatus: "ENTRY_VALIDATION_REQUIRED",
      simulatedResultType: "UNKNOWN",
      simulatedExitAt: null,
      simulatedExitPrice: null,
      simulatedPnl: null,
      entryValidationOk: false,
      message:
        "Girilen entry fiyatı, entry dakika mumunun [low, high] aralığında değil — gerçek fill doğrulanmalı.",
    };
  }

  const startIdx = relevant.findIndex((c) => c.time === entryCandle.time);
  for (let i = startIdx; i < relevant.length; i++) {
    const c = relevant[i]!;
    const hits =
      input.side === "LONG"
        ? candleHitsLong(c, input.takeProfit, input.stopLoss)
        : candleHitsShort(c, input.takeProfit, input.stopLoss);

    if (hits.tp && hits.sl) {
      return ambiguous(
        i === startIdx
          ? "Entry dakikasında TP ve SL birlikte temas — sıra bilinmiyor"
          : "Aynı 1m mumda TP ve SL birlikte temas"
      );
    }
    if (hits.sl) {
      return exit(
        input,
        input.stopLoss,
        c.time + ONE_MINUTE_MS,
        "LOSS",
        "SL önce temas (simülasyon)"
      );
    }
    if (hits.tp) {
      return exit(
        input,
        input.takeProfit,
        c.time + ONE_MINUTE_MS,
        "WIN",
        "TP önce temas (simülasyon)"
      );
    }
  }

  return {
    analysisStatus: "UNRESOLVED",
    simulatedResultType: "UNRESOLVED",
    simulatedExitAt: null,
    simulatedExitPrice: null,
    simulatedPnl: null,
    entryValidationOk: true,
    message: "Analiz penceresi içinde TP/SL temas edilmedi",
  };
}

function exit(
  input: TpslAnalysisInput,
  price: number,
  exitMs: number,
  kind: "WIN" | "LOSS",
  message: string
): TpslAnalysisResult {
  const gross = grossPnlUsdt(
    input.side,
    input.entryPrice,
    price,
    input.positionValue
  );
  const net = netPnlUsdt(gross, input.fees ?? 0, input.funding ?? 0);
  const be = classifyResultFromNetPnl(net);
  const simulatedResultType: TradeResultType =
    be === "BREAK_EVEN" ? "BREAK_EVEN" : kind;
  return {
    analysisStatus: "OK",
    simulatedResultType,
    simulatedExitAt: new Date(exitMs).toISOString(),
    simulatedExitPrice: price,
    simulatedPnl: net,
    entryValidationOk: true,
    message,
  };
}

function ambiguous(message: string): TpslAnalysisResult {
  return {
    analysisStatus: "AMBIGUOUS",
    simulatedResultType: "AMBIGUOUS",
    simulatedExitAt: null,
    simulatedExitPrice: null,
    simulatedPnl: null,
    entryValidationOk: true,
    message,
  };
}

function fail(
  status: "UNKNOWN" | "DATA_ERROR",
  message: string
): TpslAnalysisResult {
  return {
    analysisStatus: status,
    simulatedResultType: "UNKNOWN",
    simulatedExitAt: null,
    simulatedExitPrice: null,
    simulatedPnl: null,
    entryValidationOk: false,
    message,
  };
}

export async function runHistoricalTpslAnalysis(
  input: TpslAnalysisInput,
  options?: { fetchFn?: typeof fetch; nowMs?: number }
): Promise<TpslAnalysisResult> {
  const entryMs = Date.parse(input.entryDatetime);
  const endMs = input.analysisEndMs ?? Date.now();
  try {
    const candles = await fetchBinanceFuturesKlinesFrom(
      input.symbol,
      "1m",
      entryMs,
      endMs,
      { fetchFn: options?.fetchFn, nowMs: options?.nowMs }
    );
    return analyzeTpslOnCandles(input, candles);
  } catch (e) {
    return fail(
      "DATA_ERROR",
      e instanceof Error ? e.message : "Binance veri hatası"
    );
  }
}
