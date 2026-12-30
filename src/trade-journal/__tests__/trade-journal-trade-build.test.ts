import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applySimulatedAnalysis,
  tradeHasRealizedExit,
} from "../trade-journal-trade-build";
import type { TradeRecord } from "../trade-journal-types";

const base: TradeRecord = {
  id: "1",
  userId: "u",
  symbol: "BTCUSDT",
  side: "LONG",
  entryDatetime: "",
  entryPrice: 100,
  takeProfit: 110,
  stopLoss: 95,
  positionValue: 1000,
  leverage: null,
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
};

describe("trade-journal trade build", () => {
  it("does not change status to ANALYZED when realized exit exists", () => {
    const t = { ...base, status: "CLOSED" as const, exitPrice: 108, realizedPnl: 80 };
    const patch = applySimulatedAnalysis(t, {
      analysisStatus: "OK",
      simulatedResultType: "WIN",
      simulatedExitAt: "2024-01-02T00:00:00Z",
      simulatedExitPrice: 110,
      simulatedPnl: 100,
      entryValidationOk: true,
      message: "",
    });
    assert.equal(patch.status, "CLOSED");
    assert.equal(patch.simulatedPnl, 100);
  });

  it("detects realized exit", () => {
    assert.equal(tradeHasRealizedExit(base), false);
    assert.equal(tradeHasRealizedExit({ ...base, exitPrice: 1 }), true);
  });
});
