export type TradeSide = "LONG" | "SHORT";

export type TradeStatus = "DRAFT" | "OPEN" | "CLOSED" | "ANALYZED";

export type TradeResultType =
  | "WIN"
  | "LOSS"
  | "BREAK_EVEN"
  | "UNKNOWN"
  | "AMBIGUOUS"
  | "UNRESOLVED";

export type AnalysisStatus =
  | "OK"
  | "ENTRY_VALIDATION_REQUIRED"
  | "AMBIGUOUS"
  | "UNKNOWN"
  | "UNRESOLVED"
  | "DATA_ERROR";

export interface TradeRecord {
  id: string;
  userId: string;
  symbol: string;
  side: TradeSide;
  entryDatetime: string;
  entryPrice: number;
  takeProfit: number | null;
  stopLoss: number | null;
  positionValue: number;
  leverage: number | null;
  exitDatetime: string | null;
  exitPrice: number | null;
  fees: number;
  /** Net funding cash flow in USDT: positive = received, negative = paid. */
  funding: number;
  status: TradeStatus;
  resultType: TradeResultType | null;
  realizedPnl: number | null;
  simulatedPnl: number | null;
  simulatedResultType: TradeResultType | null;
  simulatedExitAt: string | null;
  simulatedExitPrice: number | null;
  analysisStatus: AnalysisStatus | null;
  riskReward: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TradeDraft = Omit<
  TradeRecord,
  "id" | "userId" | "createdAt" | "updatedAt"
> & {
  id?: string;
  userId?: string;
};

export interface TpslAnalysisInput {
  symbol: string;
  side: TradeSide;
  entryDatetime: string;
  entryPrice: number;
  takeProfit: number;
  stopLoss: number;
  positionValue: number;
  fees?: number;
  funding?: number;
  analysisEndMs?: number;
}

export interface TpslAnalysisResult {
  analysisStatus: AnalysisStatus;
  simulatedResultType: TradeResultType;
  simulatedExitAt: string | null;
  simulatedExitPrice: number | null;
  simulatedPnl: number | null;
  entryValidationOk: boolean;
  message: string;
}

export interface PerformanceSummary {
  totalTrades: number;
  winCount: number;
  lossCount: number;
  breakEvenCount: number;
  unknownCount: number;
  ambiguousCount: number;
  unresolvedCount: number;
  winRate: number | null;
  winRateDenominator: number;
  winRateExplanation: string;
  lossRate: number | null;
  grossProfit: number;
  grossLoss: number;
  netPnlActual: number;
  netPnlSimulated: number;
  avgWin: number | null;
  avgLoss: number | null;
  avgR: number | null;
  profitFactor: number | null;
  bySymbol: Record<string, { count: number; netPnl: number }>;
  bySide: Record<TradeSide, { count: number; netPnl: number }>;
}
