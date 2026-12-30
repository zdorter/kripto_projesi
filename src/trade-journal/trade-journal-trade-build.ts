import type { TpslAnalysisResult, TradeRecord, TradeStatus } from "./trade-journal-types";
import {
  classifyResultFromNetPnl,
  grossPnlUsdt,
  netPnlUsdt,
  riskRewardRatio,
  rewardUsdt,
  riskUsdt,
} from "./trade-journal-pnl";

/** Apply historical analysis without overwriting realized exit fields. */
export function applySimulatedAnalysis(
  trade: TradeRecord,
  analysis: TpslAnalysisResult
): Partial<TradeRecord> {
  const patch: Partial<TradeRecord> = {
    analysisStatus: analysis.analysisStatus,
    simulatedResultType: analysis.simulatedResultType,
    simulatedExitAt: analysis.simulatedExitAt,
    simulatedExitPrice: analysis.simulatedExitPrice,
    simulatedPnl: analysis.simulatedPnl,
    status: tradeHasRealizedExit(trade) ? trade.status : ("ANALYZED" as TradeStatus),
  };
  if (
    trade.takeProfit != null &&
    trade.stopLoss != null &&
    analysis.simulatedPnl == null
  ) {
    const risk = riskUsdt(
      trade.side,
      trade.entryPrice,
      trade.stopLoss,
      trade.positionValue
    );
    const reward = rewardUsdt(
      trade.side,
      trade.entryPrice,
      trade.takeProfit,
      trade.positionValue
    );
    patch.riskReward = riskRewardRatio(risk, reward);
  }
  return patch;
}

export function tradeHasRealizedExit(trade: TradeRecord): boolean {
  return (
    trade.exitPrice != null ||
    trade.realizedPnl != null ||
    trade.status === "CLOSED"
  );
}

export function computeRealizedFields(
  trade: Pick<
    TradeRecord,
    | "side"
    | "entryPrice"
    | "exitPrice"
    | "positionValue"
    | "fees"
    | "funding"
    | "stopLoss"
    | "takeProfit"
  >
): {
  realizedPnl: number | null;
  resultType: ReturnType<typeof classifyResultFromNetPnl> | null;
  riskReward: number | null;
} {
  if (trade.exitPrice == null) {
    return { realizedPnl: null, resultType: null, riskReward: null };
  }
  const gross = grossPnlUsdt(
    trade.side,
    trade.entryPrice,
    trade.exitPrice,
    trade.positionValue
  );
  const net = netPnlUsdt(gross, trade.fees, trade.funding);
  const resultType = classifyResultFromNetPnl(net);
  let riskReward: number | null = null;
  if (trade.stopLoss != null && trade.takeProfit != null) {
    const risk = riskUsdt(
      trade.side,
      trade.entryPrice,
      trade.stopLoss,
      trade.positionValue
    );
    const reward = rewardUsdt(
      trade.side,
      trade.entryPrice,
      trade.takeProfit,
      trade.positionValue
    );
    riskReward = riskRewardRatio(risk, reward);
  }
  return { realizedPnl: net, resultType, riskReward };
}
