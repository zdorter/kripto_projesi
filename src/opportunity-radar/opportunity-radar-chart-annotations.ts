import type { Candle } from "../wave/types";

import type {

  OpportunityStructuralLevelRef,

  OpportunityTimeframeStructureSnapshot,

  OpportunityTrendComparisonPair,

} from "./opportunity-radar-types";

import {

  buildTrendDecisionExplanation,

  formatActiveLegLine,

  formatPairMetricsLine,

  structureSummaryHeadline,

} from "./opportunity-radar-structure-visual";



export interface OpportunityChartMarkerPlan {

  barIndex: number;

  timeSec: number;

  price: number;

  label: string;

  role: "latest_labeled" | "comparison" | "break_event";

  side: "high" | "low";

}



export interface OpportunityChartConnectorPlan {

  kind: "HIGH_PAIR" | "LOW_PAIR";

  fromTimeSec: number;

  toTimeSec: number;

  fromPrice: number;

  toPrice: number;

}



export interface OpportunityChartPriceLinePlan {

  price: number;

  label: string;

  kind: "SH" | "SL";

}



export interface OpportunityChartStructureFoot {

  structureHeadline: string;

  highPairText: string;

  lowPairText: string;

  activeLegText: string;

  trendRuleText: string;

  lastSwingText: string;

}



export interface OpportunityChartAnnotationPlan {

  timeframeId: string;

  trendContext: OpportunityTimeframeStructureSnapshot["trendContext"];

  explanationText: string;

  markers: OpportunityChartMarkerPlan[];

  connectors: OpportunityChartConnectorPlan[];

  priceLines: OpportunityChartPriceLinePlan[];

  structureFoot: OpportunityChartStructureFoot;

}



const BULL_LABELS = new Set(["HH", "HL"]);

const BEAR_LABELS = new Set(["LH", "LL"]);



export function structureExplanationText(

  snap: OpportunityTimeframeStructureSnapshot

): string {

  return structureSummaryHeadline(snap);

}



function barIndexToTimeSec(candles: readonly Candle[], barIndex: number | null): number | null {

  if (barIndex === null || barIndex < 0 || barIndex >= candles.length) {

    return null;

  }

  return Math.floor(candles[barIndex]!.time / 1000);

}



function markerSideForRef(ref: OpportunityStructuralLevelRef): "high" | "low" {

  if (ref.kind === "SL" || ref.kind === "HL" || ref.kind === "LL") {

    return "low";

  }

  return "high";

}



function pushPairMarkers(

  markers: OpportunityChartMarkerPlan[],

  connectors: OpportunityChartConnectorPlan[],

  candles: readonly Candle[],

  pair: OpportunityTrendComparisonPair | null,

  kind: "HIGH_PAIR" | "LOW_PAIR"

): void {

  if (!pair) {

    return;

  }

  const prevTime = barIndexToTimeSec(candles, pair.previous.barIndex);

  const latestTime = barIndexToTimeSec(candles, pair.latest.barIndex);

  if (

    prevTime !== null &&

    pair.previous.price !== null &&

    pair.previous.barIndex !== null

  ) {

    markers.push({

      barIndex: pair.previous.barIndex,

      timeSec: prevTime,

      price: pair.previous.price,

      label: pair.previous.kind === "SH" ? "prev H" : "prev L",

      role: "comparison",

      side: markerSideForRef(pair.previous),

    });

  }

  if (

    latestTime !== null &&

    pair.latest.price !== null &&

    pair.latest.barIndex !== null

  ) {

    markers.push({

      barIndex: pair.latest.barIndex,

      timeSec: latestTime,

      price: pair.latest.price,

      label: pair.structureLabel,

      role: "latest_labeled",

      side: markerSideForRef(pair.latest),

    });

  }

  if (

    prevTime !== null &&

    latestTime !== null &&

    pair.previous.price !== null &&

    pair.latest.price !== null

  ) {

    connectors.push({

      kind,

      fromTimeSec: prevTime,

      toTimeSec: latestTime,

      fromPrice: pair.previous.price,

      toPrice: pair.latest.price,

    });

  }

}



function buildStructureFoot(

  snap: OpportunityTimeframeStructureSnapshot

): OpportunityChartStructureFoot {

  const hiLabel = snap.latestHighPair?.structureLabel ?? "—";

  const loLabel = snap.latestLowPair?.structureLabel ?? "—";

  const lastSwingText =

    snap.latestConfirmedSwingType === "HIGH"

      ? "Last confirmed swing: HIGH"

      : snap.latestConfirmedSwingType === "LOW"

        ? "Last confirmed swing: LOW"

        : "Last confirmed swing: —";



  return {

    structureHeadline: structureSummaryHeadline(snap),

    highPairText: formatPairMetricsLine("High pair", hiLabel, snap.latestHighPairMetrics),

    lowPairText: formatPairMetricsLine("Low pair", loLabel, snap.latestLowPairMetrics),

    activeLegText: formatActiveLegLine(snap.activeLegMetrics),

    trendRuleText: buildTrendDecisionExplanation(snap),

    lastSwingText,

  };

}



export function buildChartAnnotationPlan(

  snap: OpportunityTimeframeStructureSnapshot,

  candles: readonly Candle[]

): OpportunityChartAnnotationPlan {

  const markers: OpportunityChartMarkerPlan[] = [];

  const connectors: OpportunityChartConnectorPlan[] = [];

  pushPairMarkers(markers, connectors, candles, snap.latestHighPair, "HIGH_PAIR");

  pushPairMarkers(markers, connectors, candles, snap.latestLowPair, "LOW_PAIR");



  const chochBar = snap.latestChochBarIndex;

  const chochTime = barIndexToTimeSec(candles, chochBar);

  if (chochTime !== null && snap.latestChochDirection) {

    const price = candles[chochBar!]?.close ?? candles[chochBar!]?.high ?? 0;

    markers.push({

      barIndex: chochBar!,

      timeSec: chochTime,

      price,

      label: snap.latestChochDirection === "UP" ? "↑ CHoCH" : "↓ CHoCH",

      role: "break_event",

      side: snap.latestChochDirection === "UP" ? "high" : "low",

    });

  } else {

    const bosBar = snap.latestBosBarIndex;

    const bosTime = barIndexToTimeSec(candles, bosBar);

    if (bosTime !== null && snap.latestBosDirection) {

      const price = candles[bosBar!]?.close ?? candles[bosBar!]?.high ?? 0;

      markers.push({

        barIndex: bosBar!,

        timeSec: bosTime,

        price,

        label: snap.latestBosDirection === "UP" ? "↑ BOS" : "↓ BOS",

        role: "break_event",

        side: snap.latestBosDirection === "UP" ? "high" : "low",

      });

    }

  }



  const priceLines: OpportunityChartPriceLinePlan[] = [];

  const loc = snap.location;

  if (loc?.referenceSh != null) {

    priceLines.push({ price: loc.referenceSh, label: "SH", kind: "SH" });

  }

  if (loc?.referenceSl != null) {

    priceLines.push({ price: loc.referenceSl, label: "SL", kind: "SL" });

  }



  return {

    timeframeId: snap.timeframeId,

    trendContext: snap.trendContext,

    explanationText: structureExplanationText(snap),

    markers,

    connectors,

    priceLines,

    structureFoot: buildStructureFoot(snap),

  };

}



export function labelColorForStructure(label: string): "bull" | "bear" | "neutral" {

  if (BULL_LABELS.has(label)) {

    return "bull";

  }

  if (BEAR_LABELS.has(label)) {

    return "bear";

  }

  return "neutral";

}



export function significanceEmphasisClass(

  band: string | null | undefined

): string {

  switch (band) {

    case "MICRO":

      return "or-sig-micro";

    case "LOCAL":

      return "or-sig-local";

    case "STRUCTURAL":

      return "or-sig-structural";

    case "EXTENDED":

      return "or-sig-extended";

    default:

      return "or-sig-na";

  }

}


