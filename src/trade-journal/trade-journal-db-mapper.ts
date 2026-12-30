import type { TradeRecord, TradeSide, TradeStatus } from "./trade-journal-types";

export interface TradeRowDb {
  id: string;
  user_id: string;
  symbol: string;
  side: string;
  entry_datetime: string;
  entry_price: string | number;
  take_profit: string | number | null;
  stop_loss: string | number | null;
  position_value: string | number;
  leverage: string | number | null;
  exit_datetime: string | null;
  exit_price: string | number | null;
  fees: string | number;
  funding: string | number;
  status: string;
  result_type: string | null;
  realized_pnl: string | number | null;
  simulated_pnl: string | number | null;
  simulated_result_type: string | null;
  simulated_exit_at: string | null;
  simulated_exit_price: string | number | null;
  analysis_status: string | null;
  risk_reward: string | number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

function num(v: string | number | null | undefined): number | null {
  if (v == null || v === "") {
    return null;
  }
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function tradeFromDbRow(row: TradeRowDb): TradeRecord {
  return {
    id: row.id,
    userId: row.user_id,
    symbol: row.symbol,
    side: row.side as TradeSide,
    entryDatetime: row.entry_datetime,
    entryPrice: num(row.entry_price)!,
    takeProfit: num(row.take_profit),
    stopLoss: num(row.stop_loss),
    positionValue: num(row.position_value)!,
    leverage: num(row.leverage),
    exitDatetime: row.exit_datetime,
    exitPrice: num(row.exit_price),
    fees: num(row.fees) ?? 0,
    funding: num(row.funding) ?? 0,
    status: row.status as TradeStatus,
    resultType: row.result_type as TradeRecord["resultType"],
    realizedPnl: num(row.realized_pnl),
    simulatedPnl: num(row.simulated_pnl),
    simulatedResultType: row.simulated_result_type as TradeRecord["simulatedResultType"],
    simulatedExitAt: row.simulated_exit_at,
    simulatedExitPrice: num(row.simulated_exit_price),
    analysisStatus: row.analysis_status as TradeRecord["analysisStatus"],
    riskReward: num(row.risk_reward),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function tradeToDbInsert(
  trade: Omit<TradeRecord, "createdAt" | "updatedAt">,
  userId: string
): Record<string, unknown> {
  return {
    id: trade.id,
    user_id: userId,
    symbol: trade.symbol,
    side: trade.side,
    entry_datetime: trade.entryDatetime,
    entry_price: trade.entryPrice,
    take_profit: trade.takeProfit,
    stop_loss: trade.stopLoss,
    position_value: trade.positionValue,
    leverage: trade.leverage,
    exit_datetime: trade.exitDatetime,
    exit_price: trade.exitPrice,
    fees: trade.fees,
    funding: trade.funding,
    status: trade.status,
    result_type: trade.resultType,
    realized_pnl: trade.realizedPnl,
    simulated_pnl: trade.simulatedPnl,
    simulated_result_type: trade.simulatedResultType,
    simulated_exit_at: trade.simulatedExitAt,
    simulated_exit_price: trade.simulatedExitPrice,
    analysis_status: trade.analysisStatus,
    risk_reward: trade.riskReward,
    notes: trade.notes,
  };
}

export function tradeToDbUpdate(
  trade: Partial<TradeRecord>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const map: [keyof TradeRecord, string][] = [
    ["symbol", "symbol"],
    ["side", "side"],
    ["entryDatetime", "entry_datetime"],
    ["entryPrice", "entry_price"],
    ["takeProfit", "take_profit"],
    ["stopLoss", "stop_loss"],
    ["positionValue", "position_value"],
    ["leverage", "leverage"],
    ["exitDatetime", "exit_datetime"],
    ["exitPrice", "exit_price"],
    ["fees", "fees"],
    ["funding", "funding"],
    ["status", "status"],
    ["resultType", "result_type"],
    ["realizedPnl", "realized_pnl"],
    ["simulatedPnl", "simulated_pnl"],
    ["simulatedResultType", "simulated_result_type"],
    ["simulatedExitAt", "simulated_exit_at"],
    ["simulatedExitPrice", "simulated_exit_price"],
    ["analysisStatus", "analysis_status"],
    ["riskReward", "risk_reward"],
    ["notes", "notes"],
  ];
  for (const [k, col] of map) {
    if (trade[k] !== undefined) {
      out[col] = trade[k];
    }
  }
  return out;
}
