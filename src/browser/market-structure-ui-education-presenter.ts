import type { Candle } from "../wave/types";
import type {
  ChartOverlayTimeframeSliceV1,
  ChartStructureSpinePointV1,
  MarketStructureChartOverlayProjectionV1,
  MarketStructureChartOverlaySourceV1,
} from "../wave/market-structure/market-structure-chart-overlay-types";
import type { MarketStructureScenarioInterpretationContext } from "../wave/market-structure/market-structure-scenario-interpretation-types";
import { normalizeTimeframeId } from "../wave/market-structure/market-structure-bar-timestamp";
import { formatUtcTimestamp } from "./market-structure-ui-presenter";
import { buildMarketStructureEducationalOhlcvWindow } from "../wave/market-structure/market-structure-educational-ohlcv-window";
import type {
  MarketStructureUiCandleInspectorModel,
  MarketStructureUiEducationPanel,
  MarketStructureUiEducationalOhlcvWindowPanel,
  MarketStructureUiScenarioStructureNavLink,
  MarketStructureUiStructurePointRow,
  StructurePointType,
} from "./market-structure-ui-education-types";

const NOT_ESTABLISHED_TFS = new Set(["15M"]);

const RELATION_LABELS = new Set(["HH", "HL", "LH", "LL"]);

export function formatEducationPrice(value: number): string {
  if (!Number.isFinite(value)) {
    return "—";
  }
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });
}

function spinePointType(p: ChartStructureSpinePointV1): StructurePointType {
  return p.swingType === "HIGH" ? "SH" : "SL";
}

function relationFromStructureLabel(label: string | null): string | null {
  if (!label || !RELATION_LABELS.has(label)) {
    return null;
  }
  return label;
}

export function buildStructurePointRowsFromSlice(
  slice: ChartOverlayTimeframeSliceV1
): MarketStructureUiStructurePointRow[] {
  const { candles, externalSpine, timeframeId, evaluationBarIndex } = slice;
  const rows: MarketStructureUiStructurePointRow[] = [];
  let lastSh: MarketStructureUiStructurePointRow | null = null;
  let lastSl: MarketStructureUiStructurePointRow | null = null;

  for (const p of externalSpine) {
    if (p.confirmationBarIndex > evaluationBarIndex) {
      continue;
    }
    const candle = candles[p.pivotIndex];
    if (!candle) {
      continue;
    }
    const type = spinePointType(p);
    const wickPrice = type === "SH" ? candle.high : candle.low;
    const prevSame = type === "SH" ? lastSh : lastSl;
    const delta =
      prevSame !== null ? wickPrice - prevSame.wickPrice : null;

    const row: MarketStructureUiStructurePointRow = {
      rowId: `${timeframeId}:${p.pivotIndex}:${type}`,
      pivotIndex: p.pivotIndex,
      timeMs: candle.time,
      timeUtc: formatUtcTimestamp(candle.time) ?? "—",
      timeframeId,
      type,
      wickPrice,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: candle.volume,
      structureLabel:
        p.structureLabel !== "UNKNOWN" ? p.structureLabel : null,
      previousSameSidePivotIndex: prevSame?.pivotIndex ?? null,
      previousSameSideWick: prevSame?.wickPrice ?? null,
      deltaFromPreviousSameSide: delta,
      relationLabel: relationFromStructureLabel(
        p.structureLabel !== "UNKNOWN" ? p.structureLabel : null
      ),
    };
    rows.push(row);
    if (type === "SH") {
      lastSh = row;
    } else {
      lastSl = row;
    }
  }

  return rows.sort((a, b) => a.pivotIndex - b.pivotIndex);
}

export function buildCandleInspectorModel(input: {
  candles: readonly Candle[];
  pivotIndex: number;
  timeframeId: string;
  structurePoints: readonly MarketStructureUiStructurePointRow[];
  projection: MarketStructureChartOverlayProjectionV1 | null;
}): MarketStructureUiCandleInspectorModel | null {
  const candle = input.candles[input.pivotIndex];
  if (!candle) {
    return null;
  }
  const sp = input.structurePoints.find((r) => r.pivotIndex === input.pivotIndex);
  const tSec = Math.floor(candle.time / 1000);
  const eventsAtCandle =
    input.projection?.markers.filter(
      (m) => Math.floor(m.time / 1000) === tSec
    ) ?? [];
  const structureLabels = eventsAtCandle
    .filter((m) => m.category === "STRUCTURE" && m.kind !== "SH" && m.kind !== "SL")
    .map((m) => m.kind);

  return {
    pivotIndex: input.pivotIndex,
    timeMs: candle.time,
    timeUtc: formatUtcTimestamp(candle.time) ?? "—",
    timeframeId: input.timeframeId,
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    volume: candle.volume,
    structureAtCandle: sp?.type ?? null,
    structureLabels,
    eventsAtCandle,
  };
}

export function formatCandleInspectorHtml(model: MarketStructureUiCandleInspectorModel): string {
  const lines = [
    "Candle",
    model.timeUtc,
    "",
    `Open: ${formatEducationPrice(model.open)}`,
    `High: ${formatEducationPrice(model.high)}`,
    `Low: ${formatEducationPrice(model.low)}`,
    `Close: ${formatEducationPrice(model.close)}`,
    `Volume: ${formatEducationPrice(model.volume)}`,
    "",
    `Index: ${model.pivotIndex}`,
    `Timeframe: ${model.timeframeId}`,
  ];
  if (model.structureAtCandle) {
    lines.push(`Structure: ${model.structureAtCandle}`);
  }
  if (model.structureLabels.length) {
    lines.push(`Labels: ${model.structureLabels.join(", ")}`);
  }
  const breaks = model.eventsAtCandle.filter((m) => m.category === "BREAK");
  for (const b of breaks) {
    lines.push(`${b.kind} ${b.metadata.direction ?? ""}`.trim());
  }
  return lines.join("\n");
}

export function buildScenarioStructureNavLinks(
  scenario: MarketStructureScenarioInterpretationContext | null,
  structurePoints: readonly MarketStructureUiStructurePointRow[]
): MarketStructureUiScenarioStructureNavLink[] {
  if (!scenario) {
    return [];
  }
  const links: MarketStructureUiScenarioStructureNavLink[] = [];
  for (const sc of [scenario.primaryScenario, scenario.alternativeScenario]) {
    if (!sc) {
      continue;
    }
    const inv = sc.structuralInvalidation;
    if (inv.status === "SINGLE_REFERENCE" && inv.pivotIndex != null && inv.referencePrice != null) {
      const match = structurePoints.find((r) => r.pivotIndex === inv.pivotIndex);
      const side =
        inv.side === "PROTECTED_HIGH"
          ? "PROTECTED_HIGH"
          : inv.side === "PROTECTED_LOW"
            ? "PROTECTED_LOW"
            : "STRUCTURE";
      const typeLabel = match?.type ?? (inv.side === "PROTECTED_LOW" ? "SL" : "SH");
      links.push({
        label: `${typeLabel} ${formatEducationPrice(inv.referencePrice)}`,
        pivotIndex: inv.pivotIndex,
        timeMs: match?.timeMs ?? 0,
        side,
      });
    }
  }
  return links;
}

function structurePointTypeMap(
  rows: readonly MarketStructureUiStructurePointRow[]
): Partial<Record<number, StructurePointType>> {
  const map: Partial<Record<number, StructurePointType>> = {};
  for (const row of rows) {
    map[row.pivotIndex] = row.type;
  }
  return map;
}

export function presentEducationalOhlcvWindowPanel(input: {
  candles: readonly Candle[];
  evaluationBarIndex: number;
  symbol: string | null;
  structurePoints: readonly MarketStructureUiStructurePointRow[];
}): MarketStructureUiEducationalOhlcvWindowPanel | null {
  const window = buildMarketStructureEducationalOhlcvWindow({
    candles: input.candles,
    evaluationBarIndex: input.evaluationBarIndex,
    symbol: input.symbol,
    timeframeId: "1H",
    structurePointTypeByBarIndex: structurePointTypeMap(input.structurePoints),
  });
  if (window.windowSizeReturned === 0) {
    return null;
  }
  return {
    symbol: window.symbol,
    timeframeId: "1H",
    evaluationBarIndex: window.evaluationBarIndex,
    evaluationTimeUtc: formatUtcTimestamp(window.evaluationTime) ?? "—",
    windowSizeRequested: window.windowSizeRequested,
    windowSizeReturned: window.windowSizeReturned,
    firstCandleTimeUtc: formatUtcTimestamp(window.firstCandleTime) ?? "—",
    lastCandleTimeUtc: formatUtcTimestamp(window.lastCandleTime) ?? "—",
    sortOrder: window.sortOrder,
    candles: window.candles.map((c) => ({
      candleIndex: c.candleIndex,
      timeUtc: formatUtcTimestamp(c.time) ?? "—",
      open: formatEducationPrice(c.open),
      high: formatEducationPrice(c.high),
      low: formatEducationPrice(c.low),
      close: formatEducationPrice(c.close),
      volume: formatEducationPrice(c.volume),
      wickHigh: formatEducationPrice(c.wickHigh),
      wickLow: formatEducationPrice(c.wickLow),
      structurePointType: c.structurePointType,
    })),
    limitations: window.limitations,
    disclaimer:
      "Educational data only · RESEARCH ONLY · NO TRADING SIGNAL · NO PREDICTION · NO ENTRY / EXIT",
  };
}

export function presentMarketStructureEducationPanel(input: {
  chartSource: MarketStructureChartOverlaySourceV1;
  chartTimeframeId: string;
  projection: MarketStructureChartOverlayProjectionV1;
  scenarioContext: MarketStructureScenarioInterpretationContext | null;
  symbol?: string | null;
}): MarketStructureUiEducationPanel {
  const tf = normalizeTimeframeId(input.chartTimeframeId);
  if (NOT_ESTABLISHED_TFS.has(tf)) {
    return {
      chartTimeframeId: tf,
      fifteenMStatus: "NOT_ESTABLISHED",
      availability: "NOT_ESTABLISHED",
      statusMessage: "15M structure education data is not established.",
      structurePoints: [],
      scenarioNavLinks: [],
      educationalOhlcvWindow: null,
    };
  }
  const slice = input.chartSource.timeframes[tf];
  if (!slice || input.projection.availability !== "ACTIVE") {
    return {
      chartTimeframeId: tf,
      fifteenMStatus: "NOT_ESTABLISHED",
      availability: "NOT_ESTABLISHED",
      statusMessage: input.projection.statusMessage ?? "Chart not active for this timeframe.",
      structurePoints: [],
      scenarioNavLinks: [],
      educationalOhlcvWindow: null,
    };
  }
  const structurePoints = buildStructurePointRowsFromSlice(slice);
  const educationalOhlcvWindow =
    tf === "1H"
      ? presentEducationalOhlcvWindowPanel({
          candles: slice.candles,
          evaluationBarIndex: slice.evaluationBarIndex,
          symbol: input.symbol ?? null,
          structurePoints,
        })
      : null;
  return {
    chartTimeframeId: tf,
    fifteenMStatus: "NOT_ESTABLISHED",
    availability: "ACTIVE",
    statusMessage: null,
    structurePoints,
    scenarioNavLinks: buildScenarioStructureNavLinks(input.scenarioContext, structurePoints),
    educationalOhlcvWindow,
  };
}
