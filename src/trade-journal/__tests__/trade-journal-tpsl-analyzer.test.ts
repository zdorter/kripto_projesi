import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Candle } from "../../wave/types";
import { analyzeTpslOnCandles } from "../trade-journal-tpsl-analyzer";

const baseInput = {
  symbol: "BTCUSDT",
  side: "LONG" as const,
  entryDatetime: new Date("2024-01-01T12:00:30.000Z").toISOString(),
  entryPrice: 100,
  takeProfit: 110,
  stopLoss: 95,
  positionValue: 1000,
  fees: 0,
  funding: 0,
};

function candle(timeMs: number, o: number, h: number, l: number, c: number): Candle {
  return { time: timeMs, open: o, high: h, low: l, close: c, volume: 1 };
}

describe("trade-journal tpsl analyzer", () => {
  it("TP hit before SL on later candle", () => {
    const t0 = Date.parse("2024-01-01T12:00:00.000Z");
    const candles: Candle[] = [
      candle(t0, 100, 101, 99, 100),
      candle(t0 + 60_000, 100, 111, 99, 110),
    ];
    const r = analyzeTpslOnCandles(baseInput, candles);
    assert.equal(r.analysisStatus, "OK");
    assert.equal(r.simulatedResultType, "WIN");
    assert.equal(r.simulatedExitPrice, 110);
  });

  it("SL hit first", () => {
    const t0 = Date.parse("2024-01-01T12:00:00.000Z");
    const candles: Candle[] = [
      candle(t0, 100, 101, 99, 100),
      candle(t0 + 60_000, 100, 101, 94, 95),
    ];
    const r = analyzeTpslOnCandles(baseInput, candles);
    assert.equal(r.simulatedResultType, "LOSS");
  });

  it("same-candle TP and SL is AMBIGUOUS", () => {
    const t0 = Date.parse("2024-01-01T12:00:00.000Z");
    const candles: Candle[] = [
      candle(t0, 100, 115, 90, 100),
    ];
    const r = analyzeTpslOnCandles(baseInput, candles);
    assert.equal(r.analysisStatus, "AMBIGUOUS");
    assert.equal(r.simulatedResultType, "AMBIGUOUS");
  });

  it("entry price outside candle range flags validation", () => {
    const t0 = Date.parse("2024-01-01T12:00:00.000Z");
    const candles: Candle[] = [candle(t0, 105, 106, 104, 105)];
    const r = analyzeTpslOnCandles(
      { ...baseInput, entryPrice: 100 },
      candles
    );
    assert.equal(r.analysisStatus, "ENTRY_VALIDATION_REQUIRED");
  });

  it("no touch before end is UNRESOLVED", () => {
    const t0 = Date.parse("2024-01-01T12:00:00.000Z");
    const candles: Candle[] = [
      candle(t0, 100, 101, 99, 100),
      candle(t0 + 60_000, 100, 101, 99, 100),
    ];
    const r = analyzeTpslOnCandles(baseInput, candles);
    assert.equal(r.analysisStatus, "UNRESOLVED");
  });

  it("empty candles UNKNOWN", () => {
    const r = analyzeTpslOnCandles(baseInput, []);
    assert.equal(r.analysisStatus, "UNKNOWN");
  });
});
