import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tradeFromDbRow, tradeToDbInsert } from "../trade-journal-db-mapper";

describe("trade-journal db and RLS migration", () => {
  it("migration defines RLS policies on user_id", () => {
    const sql = readFileSync(
      join(process.cwd(), "supabase/migrations/001_trade_journal_trades.sql"),
      "utf8"
    );
    assert.match(sql, /enable row level security/i);
    assert.match(sql, /auth\.uid\(\)\s*=\s*user_id/);
    assert.match(sql, /trades_select_own/);
    assert.match(sql, /trades_insert_own/);
    assert.match(sql, /with check \(auth\.uid\(\) = user_id\)/);
  });

  it("maps row to domain record", () => {
    const row = {
      id: "a",
      user_id: "u",
      symbol: "ETHUSDT",
      side: "SHORT",
      entry_datetime: "2024-01-01T00:00:00Z",
      entry_price: "2000",
      take_profit: "1900",
      stop_loss: "2100",
      position_value: "500",
      leverage: "5",
      exit_datetime: null,
      exit_price: null,
      fees: "1",
      funding: "0",
      status: "OPEN",
      result_type: null,
      realized_pnl: null,
      simulated_pnl: null,
      simulated_result_type: null,
      simulated_exit_at: null,
      simulated_exit_price: null,
      analysis_status: null,
      risk_reward: null,
      notes: null,
      created_at: "2024-01-01T00:00:00Z",
      updated_at: "2024-01-01T00:00:00Z",
    };
    const t = tradeFromDbRow(row);
    assert.equal(t.symbol, "ETHUSDT");
    assert.equal(t.entryPrice, 2000);
  });

  it("insert payload binds user_id from session not trade object", () => {
    const payload = tradeToDbInsert(
      {
        id: "x",
        userId: "attacker",
        symbol: "BTCUSDT",
        side: "LONG",
        entryDatetime: "2024-01-01T00:00:00Z",
        entryPrice: 1,
        takeProfit: 2,
        stopLoss: 0.5,
        positionValue: 100,
        leverage: null,
        exitDatetime: null,
        exitPrice: null,
        fees: 0,
        funding: 0,
        status: "DRAFT",
        resultType: null,
        realizedPnl: null,
        simulatedPnl: null,
        simulatedResultType: null,
        simulatedExitAt: null,
        simulatedExitPrice: null,
        analysisStatus: null,
        riskReward: null,
        notes: null,
      },
      "real-user-id"
    );
    assert.equal(payload.user_id, "real-user-id");
  });
});
