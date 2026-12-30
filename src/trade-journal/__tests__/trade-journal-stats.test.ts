import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { TradeRecord } from "../trade-journal-types";
import { computePerformance } from "../trade-journal-stats";

function trade(partial: Partial<TradeRecord>): TradeRecord {
  return {
    id: "1",
    userId: "u",
    symbol: "BTCUSDT",
    side: "LONG",
    entryDatetime: "2024-01-01T00:00:00.000Z",
    entryPrice: 100,
    takeProfit: 110,
    stopLoss: 95,
    positionValue: 1000,
    leverage: 10,
    exitDatetime: null,
    exitPrice: null,
    fees: 0,
    funding: 0,
    status: "OPEN",
    resultType: null,
    realizedPnl: null,
    simulatedPnl: null,
    simulatedResultType: null,
    simulatedExitAt: null,
    simulatedExitPrice: null,
    analysisStatus: null,
    riskReward: null,
    notes: null,
    createdAt: "",
    updatedAt: "",
    ...partial,
  };
}

describe("trade-journal stats", () => {
  it("win rate denominator uses resolved actual results only", () => {
    const trades = [
      trade({
        exitPrice: 110,
        realizedPnl: 100,
        resultType: "WIN",
        status: "CLOSED",
      }),
      trade({
        id: "2",
        exitPrice: 95,
        realizedPnl: -50,
        resultType: "LOSS",
        status: "CLOSED",
      }),
      trade({
        id: "3",
        simulatedResultType: "WIN",
        simulatedPnl: 80,
      }),
    ];
    const actual = computePerformance(trades, "actual");
    assert.equal(actual.winRateDenominator, 2);
    assert.equal(actual.winCount, 1);
    assert.equal(actual.winRate, 0.5);

    const sim = computePerformance(trades, "simulated");
    assert.equal(sim.winRateDenominator, 1);
  });

  it("keeps actual and simulated net separate", () => {
    const trades = [
      trade({
        exitPrice: 110,
        realizedPnl: 100,
        resultType: "WIN",
        simulatedPnl: 50,
        simulatedResultType: "WIN",
      }),
    ];
    const actual = computePerformance(trades, "actual");
    const sim = computePerformance(trades, "simulated");
    assert.equal(actual.netPnlActual, 100);
    assert.equal(sim.netPnlSimulated, 50);
  });
});
