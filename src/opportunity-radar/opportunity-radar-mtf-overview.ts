import type { TrendDirection } from "../wave/types";
import type {
  OpportunityAlertLevel,
  OpportunityLocationInfo,
  OpportunityRadarSymbol,
  OpportunityRecord,
  OpportunityStructuralSnapshot,
  OpportunityTimeframeStructureSnapshot,
} from "./opportunity-radar-types";
import { OPPORTUNITY_RADAR_SYMBOLS } from "./opportunity-radar-config";
import type {
  OpportunityMtfContext,
  OpportunityOverviewFilter,
  OpportunityRadarOverviewModel,
  OpportunitySymbolOverviewRow,
  SymbolScanStatus,
} from "./opportunity-radar-mtf-overview-types";

const COIN_LABEL: Record<OpportunityRadarSymbol, string> = {
  BTCUSDT: "BTC",
  ETHUSDT: "ETH",
  BNBUSDT: "BNB",
  SOLUSDT: "SOL",
  LINKUSDT: "LINK",
  SUIUSDT: "SUI",
  AAVEUSDT: "AAVE",
  ZECUSDT: "ZEC",
  AVAXUSDT: "AVAX",
};

export function coinLabelForSymbol(symbol: OpportunityRadarSymbol): string {
  return COIN_LABEL[symbol];
}

export function formatTrendCompact(trend: TrendDirection | null): string {
  if (trend === "BULLISH") return "BULL";
  if (trend === "BEARISH") return "BEAR";
  if (trend === "NEUTRAL") return "NEUT";
  return "—";
}

export function classifyMtfOverviewContext(
  snapshot: OpportunityStructuralSnapshot
): OpportunityMtfContext {
  const h4 = snapshot.timeframes["4H"].trendContext;
  const h1 = snapshot.timeframes["1H"].trendContext;
  const m15 = snapshot.timeframes["15M"].trendContext;
  const m5 = snapshot.timeframes["5M"].trendContext;

  if (
    h4 !== "NEUTRAL" &&
    h1 !== "NEUTRAL" &&
    ((h4 === "BULLISH" && h1 === "BEARISH") || (h4 === "BEARISH" && h1 === "BULLISH"))
  ) {
    return "COUNTER-TREND";
  }

  if (
    h1 !== "NEUTRAL" &&
    m15 !== "NEUTRAL" &&
    h1 !== m15
  ) {
    return "CONFLICT";
  }

  const alignedCore =
    h1 !== "NEUTRAL" &&
    m15 !== "NEUTRAL" &&
    h1 === m15 &&
    (h4 === "NEUTRAL" || h4 === h1);

  if (alignedCore && m5 === "NEUTRAL") {
    return "ALIGNED";
  }

  if (alignedCore && m5 !== "NEUTRAL" && m5 !== h1) {
    return "TRANSITION";
  }

  if (h1 === "NEUTRAL" && m15 === "NEUTRAL" && h4 === "NEUTRAL") {
    return "NO CLEAR SETUP";
  }

  if (h1 !== "NEUTRAL" && m15 !== "NEUTRAL" && h1 === m15) {
    return "ALIGNED";
  }

  return "NO CLEAR SETUP";
}

function locationRegionShort(classification: string): string | null {
  if (classification === "UPPER_STRUCTURE_REGION") return "UPPER";
  if (classification === "LOWER_STRUCTURE_REGION") return "LOWER";
  if (classification === "ABOVE_STRUCTURE_RANGE") return "ABOVE";
  if (classification === "BELOW_STRUCTURE_RANGE") return "BELOW";
  if (classification === "NO_ESTABLISHED_LOCATION") return null;
  return null;
}

/** Prefer 1H location for overview; include explicit TF in label. */
export function formatLocationOverviewLabel(
  snapshot: OpportunityStructuralSnapshot
): string {
  const primary: OpportunityTimeframeStructureSnapshot = snapshot.timeframes["1H"];
  const loc: OpportunityLocationInfo | null = primary.location;
  if (!loc) {
    return "—";
  }
  const region = locationRegionShort(loc.classification);
  if (!region) {
    return "—";
  }
  return `${loc.timeframeId} ${region}`;
}

export function formatLiquidityOverviewLabel(
  snapshot: OpportunityStructuralSnapshot
): string {
  const m5 = snapshot.timeframes["5M"].liquiditySummary.trim();
  if (!m5 || m5 === "—") {
    return "—";
  }
  return m5.replace(/ · /g, " · ").slice(0, 48);
}

function latestLabel(labels: readonly string[]): string | null {
  return labels.length > 0 ? labels[labels.length - 1]! : null;
}

/** Most recent meaningful confirmed structure event (5M first, then 15M, 4H). */
export function pickHtfStructureEventLabel(
  record: OpportunityRecord | null | undefined
): string | null {
  const br = record?.alertSnapshot?.htf4hBreak;
  if (!br) {
    return null;
  }
  const dir = br.direction === "UP" ? "UP" : "DOWN";
  return `4H break ${dir} · ${br.referenceStructureLabel} @ ${br.referencePrice}`;
}

export function pickOverviewEventLabel(snapshot: OpportunityStructuralSnapshot): string {
  const order = ["5M", "15M", "1H", "4H"] as const;
  for (const tf of order) {
    const t = snapshot.timeframes[tf];
    if (t.latestChochDirection && t.latestChochBarIndex != null) {
      return `${tf} CHoCH ${t.latestChochDirection}`;
    }
  }
  for (const tf of order) {
    const t = snapshot.timeframes[tf];
    const hi = latestLabel(t.highStructureLabels);
    const lo = latestLabel(t.lowStructureLabels);
    if (tf === "5M" && lo) {
      return `5M ${lo}`;
    }
    if (hi) {
      return `${tf} ${hi}`;
    }
    if (lo) {
      return `${tf} ${lo}`;
    }
  }
  return "—";
}

export function formatOpportunityLevelLabel(
  level: OpportunityAlertLevel | null
): string {
  if (!level) return "—";
  if (level === "SETUP_DEVELOPING") return "SETUP DEVELOPING";
  if (level === "HTF_STRUCTURE_TRANSITION") return "4H TRANSITION";
  if (level === "HTF_STRUCTURE_LEG_FORMING") return "4H LEG FORMING";
  return level.replace(/_/g, " ");
}

export function buildSymbolOverviewRow(input: {
  symbol: OpportunityRadarSymbol;
  scanStatus: SymbolScanStatus;
  scanError?: string | null;
  structuralSnapshot: OpportunityStructuralSnapshot | null;
  liveDetectedRecord: OpportunityRecord | null;
  latestStoredRecord: OpportunityRecord | null;
}): OpportunitySymbolOverviewRow {
  const snap = input.structuralSnapshot;
  const activeStored =
    input.latestStoredRecord?.lifecyclePhase === "EXPIRED"
      ? null
      : input.latestStoredRecord;

  const liveLevel =
    input.liveDetectedRecord?.lifecyclePhase === "EXPIRED"
      ? null
      : input.liveDetectedRecord?.alertLevel ?? null;
  /** Active stored chain level wins over a lower live detection (lifecycle monotonicity). */
  const currentLevel = activeStored?.alertLevel ?? liveLevel;
  const opportunityRecord = activeStored ?? input.liveDetectedRecord;

  if (input.scanStatus === "DATA_ERROR" || !snap) {
    return {
      symbol: input.symbol,
      coinLabel: coinLabelForSymbol(input.symbol),
      scanStatus: "DATA_ERROR",
      scanError: input.scanError ?? "fetch failed",
      trend4h: null,
      trend1h: null,
      trend15m: null,
      trend5m: null,
      currentOpportunityLevel: null,
      mtfContext: "NO CLEAR SETUP",
      locationLabel: "—",
      liquidityLabel: "—",
      eventLabel: "—",
      structuralSnapshot: null,
      latestStoredRecord: activeStored,
      liveDetectedRecord: input.liveDetectedRecord,
    };
  }

  return {
    symbol: input.symbol,
    coinLabel: coinLabelForSymbol(input.symbol),
    scanStatus: "OK",
    scanError: null,
    trend4h: snap.timeframes["4H"].trendContext,
    trend1h: snap.timeframes["1H"].trendContext,
    trend15m: snap.timeframes["15M"].trendContext,
    trend5m: snap.timeframes["5M"].trendContext,
    currentOpportunityLevel: currentLevel,
    mtfContext: classifyMtfOverviewContext(snap),
    locationLabel: formatLocationOverviewLabel(snap),
    liquidityLabel: formatLiquidityOverviewLabel(snap),
    eventLabel:
      pickHtfStructureEventLabel(opportunityRecord) ?? pickOverviewEventLabel(snap),
    structuralSnapshot: snap,
    latestStoredRecord: activeStored,
    liveDetectedRecord: input.liveDetectedRecord,
  };
}

export function buildEmptyOverviewModel(): OpportunityRadarOverviewModel {
  const rows = OPPORTUNITY_RADAR_SYMBOLS.map((symbol) =>
    buildSymbolOverviewRow({
      symbol,
      scanStatus: "DATA_ERROR",
      scanError: "not scanned",
      structuralSnapshot: null,
      liveDetectedRecord: null,
      latestStoredRecord: null,
    })
  );
  return {
    lastScanUtc: null,
    dataStatus: "Awaiting scan",
    rows,
  };
}

export function filterOverviewRows(
  rows: readonly OpportunitySymbolOverviewRow[],
  filter: OpportunityOverviewFilter
): OpportunitySymbolOverviewRow[] {
  if (filter === "ALL") {
    return [...rows];
  }
  return rows.filter((r) => r.currentOpportunityLevel === filter);
}

export function rowMatchesFilter(
  row: OpportunitySymbolOverviewRow,
  filter: OpportunityOverviewFilter
): boolean {
  if (filter === "ALL") return true;
  return row.currentOpportunityLevel === filter;
}
