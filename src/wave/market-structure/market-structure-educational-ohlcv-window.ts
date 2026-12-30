import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import type {
  BuildMarketStructureEducationalOhlcvWindowInput,
  EducationalOhlcvCandleRow,
  MarketStructureEducationalOhlcvWindow,
} from "./market-structure-educational-ohlcv-window-types";
import {
  EDUCATIONAL_OHLCV_WINDOW_DEFAULT_SIZE,
  EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME,
  MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_SCHEMA_VERSION,
} from "./market-structure-educational-ohlcv-window-types";
import {
  assertNoForbiddenEducationalOhlcvWindowKeys,
  assertNoForbiddenEducationalOhlcvWindowTokens,
} from "./market-structure-educational-ohlcv-window-forbidden";

function emptyWindow(
  input: BuildMarketStructureEducationalOhlcvWindowInput,
  windowSizeRequested: number,
  unresolved: readonly string[],
  limitations: readonly string[]
): MarketStructureEducationalOhlcvWindow {
  return finalize(
    {
      symbol: input.symbol ?? null,
      timeframeId: EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME,
      windowSizeRequested,
      windowSizeReturned: 0,
      evaluationBarIndex: Number.isInteger(input.evaluationBarIndex)
        ? input.evaluationBarIndex
        : -1,
      evaluationTime: null,
      firstCandleTime: null,
      lastCandleTime: null,
      sortOrder: "OLDEST_TO_NEWEST",
      candles: [],
      unresolved,
      limitations,
      researchFlags: [
        "EDUCATIONAL_DATA_ONLY",
        "NO_TRADING_SIGNAL",
        "NO_PREDICTION",
        "NO_ENTRY_EXIT",
      ],
    },
    input
  );
}

function finalize(
  partial: Omit<
    MarketStructureEducationalOhlcvWindow,
    "schemaVersion" | "ruleId"
  >,
  _input: BuildMarketStructureEducationalOhlcvWindowInput
): MarketStructureEducationalOhlcvWindow {
  const out: MarketStructureEducationalOhlcvWindow = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_OHLCV_WINDOW_RULE_ID,
    ...partial,
  };
  assertNoForbiddenEducationalOhlcvWindowKeys(out);
  assertNoForbiddenEducationalOhlcvWindowTokens(JSON.stringify(out));
  return out;
}

export function buildMarketStructureEducationalOhlcvWindow(
  input: BuildMarketStructureEducationalOhlcvWindowInput
): MarketStructureEducationalOhlcvWindow {
  const researchFlags = [
    "EDUCATIONAL_DATA_ONLY",
    "NO_TRADING_SIGNAL",
    "NO_PREDICTION",
    "NO_ENTRY_EXIT",
  ] as const;
  const limitations = [
    "Educational OHLCV window is read-only candle history for structure study. It does not generate trade signals.",
  ] as const;

  const tfRaw = input.timeframeId ?? EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME;
  const tf = normalizeTimeframeId(tfRaw);
  if (tf !== EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME) {
    return emptyWindow(input, input.windowSize ?? EDUCATIONAL_OHLCV_WINDOW_DEFAULT_SIZE, [
      `Educational OHLCV window supports ${EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME} only; received ${tf}.`,
    ], [...limitations, "Timeframe guard rejected non-1H request."]);
  }

  const windowSizeRequested = Math.max(
    1,
    Math.floor(input.windowSize ?? EDUCATIONAL_OHLCV_WINDOW_DEFAULT_SIZE)
  );
  const candles = input.candles ?? [];

  if (candles.length === 0) {
    return emptyWindow(input, windowSizeRequested, ["No OHLCV candles supplied."], [
      ...limitations,
      "Empty candle series.",
    ]);
  }

  const evaluationBarIndex = input.evaluationBarIndex;
  if (!Number.isInteger(evaluationBarIndex) || evaluationBarIndex < 0) {
    return emptyWindow(input, windowSizeRequested, ["evaluationBarIndex must be a non-negative integer."], [
      ...limitations,
    ]);
  }

  if (evaluationBarIndex >= candles.length) {
    return emptyWindow(input, windowSizeRequested, [
      "evaluationBarIndex must refer to an existing candle index (no future bars).",
    ], [...limitations]);
  }

  const startIndex = Math.max(0, evaluationBarIndex - windowSizeRequested + 1);
  const rows: EducationalOhlcvCandleRow[] = [];
  const structureMap = input.structurePointTypeByBarIndex ?? {};

  for (let i = startIndex; i <= evaluationBarIndex; i++) {
    const c = candles[i];
    if (!c) {
      continue;
    }
    rows.push({
      candleIndex: i,
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume,
      wickHigh: c.high,
      wickLow: c.low,
      structurePointType: structureMap[i] ?? null,
    });
  }

  for (const row of rows) {
    if (row.candleIndex > evaluationBarIndex) {
      throw new Error("educational window includes candle index after evaluation bar");
    }
  }

  const unresolved: string[] = [];
  if (rows.length < windowSizeRequested) {
    unresolved.push(
      `Only ${rows.length} closed candles available before evaluation bar; requested ${windowSizeRequested}.`
    );
  }

  const evalCandle = candles[evaluationBarIndex]!;

  return finalize(
    {
      symbol: input.symbol ?? null,
      timeframeId: EDUCATIONAL_OHLCV_WINDOW_TIMEFRAME,
      windowSizeRequested,
      windowSizeReturned: rows.length,
      evaluationBarIndex,
      evaluationTime: evalCandle.time,
      firstCandleTime: rows[0]?.time ?? null,
      lastCandleTime: rows[rows.length - 1]?.time ?? null,
      sortOrder: "OLDEST_TO_NEWEST",
      candles: rows,
      unresolved,
      limitations: [...limitations],
      researchFlags: [...researchFlags],
    },
    input
  );
}
