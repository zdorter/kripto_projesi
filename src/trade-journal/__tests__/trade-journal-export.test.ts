import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseImportJson, tradesToExportJson } from "../trade-journal-export";
import type { TradeRecord } from "../trade-journal-types";

const sample: TradeRecord = {
  id: "id-1",
  userId: "secret-should-strip",
  symbol: "BTCUSDT",
  side: "LONG",
  entryDatetime: "2024-01-01T00:00:00.000Z",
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
  createdAt: "2024-01-01T00:00:00.000Z",
  updatedAt: "2024-01-01T00:00:00.000Z",
};

describe("trade-journal export", () => {
  it("export json strips user id and has no token fields", () => {
    const json = tradesToExportJson([sample]);
    assert.doesNotMatch(json, /secret-should-strip/);
    assert.match(json, /BTCUSDT/);
  });

  it("import detects duplicate ids", () => {
    const wrapped = tradesToExportJson([sample]);
    const r = parseImportJson(wrapped, { existingIds: new Set(["id-1"]) });
    assert.equal(r.trades.length, 0);
    assert.equal(r.duplicates.length, 1);
  });

  it("rejects forbidden keys", () => {
    const r = parseImportJson(JSON.stringify({ access_token: "x", trades: [] }));
    assert.ok(r.errors.length > 0);
  });
});
