import type { TradeSide } from "./trade-journal-types";

/** Position value = USDT notional; leverage is NOT applied again to PnL. */
export function grossPnlUsdt(
  side: TradeSide,
  entryPrice: number,
  exitPrice: number,
  positionValueUsdt: number
): number {
  if (entryPrice <= 0 || positionValueUsdt <= 0) {
    return 0;
  }
  if (side === "LONG") {
    return positionValueUsdt * ((exitPrice - entryPrice) / entryPrice);
  }
  return positionValueUsdt * ((entryPrice - exitPrice) / entryPrice);
}

export function netPnlUsdt(
  gross: number,
  fees: number,
  funding: number
): number {
  return gross - fees + funding;
}

export function riskUsdt(
  side: TradeSide,
  entryPrice: number,
  stopLoss: number,
  positionValueUsdt: number
): number {
  return Math.abs(grossPnlUsdt(side, entryPrice, stopLoss, positionValueUsdt));
}

export function rewardUsdt(
  side: TradeSide,
  entryPrice: number,
  takeProfit: number,
  positionValueUsdt: number
): number {
  return Math.abs(grossPnlUsdt(side, entryPrice, takeProfit, positionValueUsdt));
}

export function riskRewardRatio(risk: number, reward: number): number | null {
  if (risk <= 0 || reward <= 0) {
    return null;
  }
  return reward / risk;
}

export function rMultiple(netPnl: number, risk: number): number | null {
  if (risk <= 0) {
    return null;
  }
  return netPnl / risk;
}

export function marginEstimateUsdt(
  positionValueUsdt: number,
  leverage: number | null
): number | null {
  if (!leverage || leverage <= 0) {
    return null;
  }
  return positionValueUsdt / leverage;
}

export function classifyResultFromNetPnl(
  netPnl: number,
  breakEvenEpsilon = 0.01
): "WIN" | "LOSS" | "BREAK_EVEN" {
  if (Math.abs(netPnl) <= breakEvenEpsilon) {
    return "BREAK_EVEN";
  }
  return netPnl > 0 ? "WIN" : "LOSS";
}
