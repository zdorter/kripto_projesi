/**
 * READ-ONLY: BTCUSDT 4H trendContext diagnostic for Opportunity Radar.
 * Not imported by production UI, detector, or lifecycle.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Candle } from "../wave/types";
import type { SwingPoint, TrendDirection } from "../wave/types";
import { BinanceFuturesOhlcvProvider } from "../providers/binance-ohlcv";
import { buildMarketStructureSnapshotAtBar } from "../wave/market-structure/market-structure-snapshot";
import {
  classifyHighStructure,
  classifyLowStructure,
  detectTrend,
} from "../wave/trend-detector";
import type { ClassifiedStructureEvent } from "../wave/market-structure/market-structure-break-types";
import {
  OPPORTUNITY_RADAR_CANDLE_LIMIT,
  OPPORTUNITY_RADAR_SWING_CONFIG,
  closedEvaluationBarIndex,
} from "./opportunity-radar-config";
import { fetchOpportunityRadarCandles } from "./opportunity-radar-evaluator";
import { buildTimeframeStructureSnapshot } from "./opportunity-radar-structure";
import { buildChartAnnotationPlan } from "./opportunity-radar-chart-annotations";
import { buildTrendDecisionExplanation } from "./opportunity-radar-structure-visual";
import { describeLocationForSnapshot } from "./opportunity-radar-location";

export const BTC_4H_TREND_DIAGNOSTIC_OUTPUT = {
  json: "out/or-btc-4h-trend-diagnostic.json",
  md: "out/or-btc-4h-trend-diagnostic.md",
} as const;

export interface SwingSequenceRow {
  bar: number;
  price: number;
  swingType: "HIGH" | "LOW";
  structureLabel: "HH" | "HL" | "LH" | "LL" | "SH" | "SL";
  previousBar: number | null;
  previousPrice: number | null;
  confirmationBar: number;
}

export interface BreakEventRow {
  bar: number;
  event: "BOS UP" | "BOS DOWN" | "CHoCH UP" | "CHoCH DOWN";
  direction: "UP" | "DOWN";
  referenceBar: number;
  referencePrice: number;
  triggerClose: number | null;
  trendAtClassification: TrendDirection;
  knownAtBar: number;
}

export interface Btc4hTrendDiagnosticReport {
  evaluationTimeUtc: string;
  symbol: "BTCUSDT";
  timeframe: "4H";
  swingConfig: typeof OPPORTUNITY_RADAR_SWING_CONFIG;
  candleLimit: number;
  codePath: readonly {
    step: string;
    file: string;
    function: string;
    input: string;
    output: string;
  }[];
  lookback: {
    candleCountAtFetch: number;
    evaluationBarIndex: number;
    effectiveHistoryBars: string;
    confirmedSwingDependency: string;
    breakObservationDependency: string;
    trendDependency: string;
  };
  snapshot4h: Record<string, unknown>;
  trendDecision: {
    detectTrendResult: TrendDirection;
    protectedTrendContext: TrendDirection;
    explanationRule: string;
    prevHigh: { bar: number; price: number } | null;
    lastHigh: { bar: number; price: number } | null;
    prevLow: { bar: number; price: number } | null;
    lastLow: { bar: number; price: number } | null;
    highStructure: string | null;
    lowStructure: string | null;
    lastConfirmedSwingType: "HIGH" | "LOW" | null;
    noteBosChoch: string;
  };
  shSlOrigin: {
    sh: { bar: number; price: number; source: string; zigzagLabel: string | null };
    sl: { bar: number; price: number; source: string; zigzagLabel: string | null };
    locationClassification: string | null;
    slIsTrendInvalidation: boolean;
    slMeaning: string;
  };
  swingSequenceLast50: SwingSequenceRow[];
  hhHlLhLlChronology: string[];
  breakEventsLast10Each: BreakEventRow[];
  breakEventsChronologicalAll: BreakEventRow[];
  microVsStructural: {
    latestHighPairBand: string | null;
    latestLowPairBand: string | null;
    activeLegBand: string | null;
    last20SwingLabels: string[];
    verdict: "INTERNAL / MICRO" | "STRUCTURAL" | "MIXED";
    rationale: string;
  };
  chartAlignment: {
    annotationMarkerBars: number[];
    latestHighPairBars: [number | null, number | null];
    latestLowPairBars: [number | null, number | null];
    spineShSlBars: [number | null, number | null];
  };
  priceContext: {
    evaluationClose: number;
    windowHigh: number;
    windowLow: number;
    approxMoveDescription: string;
  };
  counts: {
    confirmedSwings: number;
    bos: number;
    choch: number;
    breakObservations: number;
    latestPairHighBarDistance: number | null;
    latestPairLowBarDistance: number | null;
    activeLegBarDistance: number | null;
  };
  classification: {
    primary: "A" | "B" | "C" | "D" | "E";
    labels: string[];
    rootCause: string;
  };
  evidence: string[];
  recommendationNextResearch: string[];
  raw: {
    classifiedEvents: ClassifiedStructureEvent[];
    confirmedSwings: SwingPoint[];
  };
}

function labelSwing(
  swing: SwingPoint,
  prevSame: SwingPoint | null
): SwingSequenceRow["structureLabel"] {
  if (!prevSame) {
    return swing.type === "HIGH" ? "SH" : "SL";
  }
  if (swing.type === "HIGH") {
    return classifyHighStructure(prevSame, swing);
  }
  return classifyLowStructure(prevSame, swing);
}

export function buildSwingSequence(
  confirmed: readonly SwingPoint[],
  rightBars: number,
  takeLast: number
): SwingSequenceRow[] {
  const ordered = [...confirmed].sort((a, b) => a.index - b.index);
  const sliceBars = new Set(ordered.slice(-takeLast).map((s) => s.index));
  const rows: SwingSequenceRow[] = [];
  let prevHigh: SwingPoint | null = null;
  let prevLow: SwingPoint | null = null;
  for (const s of ordered) {
    if (s.type === "HIGH") {
      const label = labelSwing(s, prevHigh);
      if (sliceBars.has(s.index)) {
        rows.push({
          bar: s.index,
          price: s.price,
          swingType: "HIGH",
          structureLabel: label,
          previousBar: prevHigh?.index ?? null,
          previousPrice: prevHigh?.price ?? null,
          confirmationBar: s.index + rightBars,
        });
      }
      prevHigh = s;
    } else {
      const label = labelSwing(s, prevLow);
      if (sliceBars.has(s.index)) {
        rows.push({
          bar: s.index,
          price: s.price,
          swingType: "LOW",
          structureLabel: label,
          previousBar: prevLow?.index ?? null,
          previousPrice: prevLow?.price ?? null,
          confirmationBar: s.index + rightBars,
        });
      }
      prevLow = s;
    }
  }
  return rows;
}

function mapBreakEvent(
  e: ClassifiedStructureEvent,
  candles: readonly Candle[]
): BreakEventRow {
  const eventLabel =
    e.eventType === "BOS"
      ? e.direction === "UP"
        ? "BOS UP"
        : "BOS DOWN"
      : e.direction === "UP"
        ? "CHoCH UP"
        : "CHoCH DOWN";
  const close = candles[e.triggerBarIndex]?.close ?? null;
  return {
    bar: e.triggerBarIndex,
    event: eventLabel,
    direction: e.direction,
    referenceBar: e.referencePivotIndex,
    referencePrice: e.referencePrice,
    triggerClose: close,
    trendAtClassification: e.trendContextAtClassification,
    knownAtBar: e.knownAtBarIndex,
  };
}

export function buildBtc4hTrendDiagnosticFromCandles(
  candles4h: readonly Candle[],
  evaluationTimeUtc: string
): Btc4hTrendDiagnosticReport {
  const E = closedEvaluationBarIndex(candles4h.length);
  const msl = buildMarketStructureSnapshotAtBar({
    candles: [...candles4h],
    evaluationBarIndex: E,
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
  });
  const tfSnap = buildTimeframeStructureSnapshot("4H", candles4h);
  const location = describeLocationForSnapshot(
    msl,
    E,
    candles4h[E]!.close,
    "4H"
  );
  const chartPlan = buildChartAnnotationPlan(tfSnap, candles4h);

  const highs = msl.confirmedSwings.filter((s) => s.type === "HIGH");
  const lows = msl.confirmedSwings.filter((s) => s.type === "LOW");
  const prevHigh = highs.length >= 2 ? highs[highs.length - 2]! : null;
  const lastHigh = highs.length >= 1 ? highs[highs.length - 1]! : null;
  const prevLow = lows.length >= 2 ? lows[lows.length - 2]! : null;
  const lastLow = lows.length >= 1 ? lows[lows.length - 1]! : null;
  const hiStruct =
    prevHigh && lastHigh ? classifyHighStructure(prevHigh, lastHigh) : null;
  const loStruct =
    prevLow && lastLow ? classifyLowStructure(prevLow, lastLow) : null;
  const lastSwing = msl.confirmedSwings[msl.confirmedSwings.length - 1] ?? null;

  const breakRows = msl.break.classifiedEvents
    .filter((e) => e.knownAtBarIndex <= E)
    .map((e) => mapBreakEvent(e, candles4h))
    .sort((a, b) => a.knownAtBar - b.knownAtBar);

  const last10 = (kind: BreakEventRow["event"]) =>
    breakRows.filter((r) => r.event === kind).slice(-10);

  const breakEventsLast10Each = [
    ...last10("BOS UP"),
    ...last10("BOS DOWN"),
    ...last10("CHoCH UP"),
    ...last10("CHoCH DOWN"),
  ].sort((a, b) => a.knownAtBar - b.knownAtBar);

  const swingSeq50 = buildSwingSequence(
    msl.confirmedSwings,
    OPPORTUNITY_RADAR_SWING_CONFIG.rightBars,
    50
  );

  const hhHlSeq = swingSeq50.map(
    (r) => `bar ${r.bar} | ${r.price.toFixed(1)} | ${r.swingType} | ${r.structureLabel}`
  );

  const spineHigh = msl.zigzag.externalStructure
    .filter((s) => s.type === "HIGH" && s.confirmationBarIndex <= E)
    .sort((a, b) => a.pivotIndex - b.pivotIndex)
    .pop();
  const spineLow = msl.zigzag.externalStructure
    .filter((s) => s.type === "LOW" && s.confirmationBarIndex <= E)
    .sort((a, b) => a.pivotIndex - b.pivotIndex)
    .pop();

  const hiBand = tfSnap.latestHighPairMetrics?.significanceBand ?? null;
  const loBand = tfSnap.latestLowPairMetrics?.significanceBand ?? null;
  const legBand = tfSnap.activeLegMetrics?.significanceBand ?? null;

  const last20Labels = buildSwingSequence(
    msl.confirmedSwings,
    OPPORTUNITY_RADAR_SWING_CONFIG.rightBars,
    20
  ).map((r) => `${r.structureLabel}@${r.bar}`);

  let microVerdict: Btc4hTrendDiagnosticReport["microVsStructural"]["verdict"] =
    "MIXED";
  let microRationale = "";
  if (
    (hiBand === "MICRO" || hiBand === "LOCAL") &&
    (loBand === "MICRO" || loBand === "LOCAL")
  ) {
    microVerdict = "INTERNAL / MICRO";
    microRationale = `Latest HIGH pair band=${hiBand}, LOW pair band=${loBand} (OR significance metric).`;
  } else if (
    hiBand === "STRUCTURAL" ||
    hiBand === "EXTENDED" ||
    loBand === "STRUCTURAL" ||
    loBand === "EXTENDED"
  ) {
    microVerdict = "STRUCTURAL";
    microRationale = `Latest pair bands high=${hiBand} low=${loBand}.`;
  } else {
    microRationale = `Bands high=${hiBand} low=${loBand} leg=${legBand}.`;
  }

  const windowLow = Math.min(...candles4h.map((c) => c.low));
  const windowHigh = Math.max(...candles4h.map((c) => c.high));

  const classifications: string[] = [];
  let primary: Btc4hTrendDiagnosticReport["classification"]["primary"] = "E";

  if (tfSnap.trendContext === "BULLISH" && hiStruct === "HH" && loStruct === "HL") {
    classifications.push("A_partial");
  }
  if (microVerdict === "INTERNAL / MICRO") {
    classifications.push("B");
  }
  classifications.push("C");
  if (microVerdict === "INTERNAL / MICRO") {
    classifications.push("D");
  }

  if (classifications.includes("B") && classifications.includes("C")) {
    primary = "B";
  } else if (classifications.includes("C")) {
    primary = "C";
  }

  const rootCause =
    tfSnap.trendContext === "BULLISH"
      ? `trendContext comes from detectTrend(confirmedSwings): latest high structure ${hiStruct}, latest low structure ${loStruct}, last confirmed swing ${lastSwing?.type ?? "—"}. BOS/CHoCH counts (${tfSnap.bosCount}/${tfSnap.chochCount}) do not override this rule. SH/SL in UI are external zigzag spine references for location (${location?.classification ?? "—"}), not trend invalidation levels.`
      : "Trend not BULLISH at evaluation.";

  const evidence = [
    buildTrendDecisionExplanation(tfSnap),
    `Evaluation bar E=${E}, close=${candles4h[E]!.close}`,
    location
      ? `Price vs spine: SH ${location.referenceSh} bar ${location.referenceShBar}, SL ${location.referenceSl} bar ${location.referenceSlBar}, class=${location.classification}`
      : "No location",
    `detectTrend direct: ${detectTrend([...msl.confirmedSwings])}`,
    `protected.trendContext: ${msl.protected.trendContext}`,
  ];

  return {
    evaluationTimeUtc,
    symbol: "BTCUSDT",
    timeframe: "4H",
    swingConfig: OPPORTUNITY_RADAR_SWING_CONFIG,
    candleLimit: OPPORTUNITY_RADAR_CANDLE_LIMIT,
    codePath: [
      {
        step: "1 Candles",
        file: "src/opportunity-radar/opportunity-radar-evaluator.ts",
        function: "fetchOpportunityRadarCandles",
        input: "OhlcvProvider, symbol, limit=300 per TF, interval 4h",
        output: "Candle[] for 4H",
      },
      {
        step: "2 MSL snapshot",
        file: "src/wave/market-structure/market-structure-snapshot.ts",
        function: "buildMarketStructureSnapshotAtBar",
        input: "candles[0..E], swingConfig 2/2/14/0.3",
        output: "confirmedSwings, structurePairs, zigzag, protected, break",
      },
      {
        step: "3 Swings",
        file: "src/wave/swing-detector.ts",
        function: "detectSwings",
        input: "effectiveCandles, swingConfig",
        output: "SwingPoint[] filtered to confirmed at E",
      },
      {
        step: "4 Break",
        file: "src/wave/market-structure/market-structure-break.ts",
        function: "buildMarketStructureBreakContext",
        input: "snapshot + candles",
        output: "breakObservations, classifiedEvents (BOS/CHoCH)",
      },
      {
        step: "5 Trend",
        file: "src/wave/trend-detector.ts",
        function: "detectTrend",
        input: "confirmedSwings (last 2 highs, last 2 lows, last swing type)",
        output: "BULLISH | BEARISH | NEUTRAL",
      },
      {
        step: "6 Protected",
        file: "src/wave/market-structure/market-structure-protected.ts",
        function: "buildMarketStructureProtectedContext",
        input: "MSL core snapshot",
        output: "protected.trendContext (= detectTrend result, read-only)",
      },
      {
        step: "7 OR snapshot",
        file: "src/opportunity-radar/opportunity-radar-structure.ts",
        function: "buildTimeframeStructureSnapshot",
        input: "4H candles",
        output: "trendContext = snapshot.protected.trendContext, BOS/CHoCH counts, pairs, SH/SL spine via location",
      },
    ],
    lookback: {
      candleCountAtFetch: candles4h.length,
      evaluationBarIndex: E,
      effectiveHistoryBars: `All ${candles4h.length} fetched bars; evaluation uses indices 0..E inclusive (E=candleCount-1). No separate "last 20 bars" trend window.`,
      confirmedSwingDependency: `All confirmed swings with pivotIndex + rightBars(${OPPORTUNITY_RADAR_SWING_CONFIG.rightBars}) <= E`,
      breakObservationDependency:
        "Break context uses full confirmed structure + protected registry at E (see MSL-4 limitations in snapshot)",
      trendDependency:
        "Only last two confirmed HIGH swings, last two confirmed LOW swings, and chronologically last confirmed swing type (detectTrend)",
    },
    snapshot4h: {
      trendContext: tfSnap.trendContext,
      evaluationBarIndex: tfSnap.evaluationBarIndex,
      evaluationPrice: tfSnap.evaluationPrice,
      bosCount: tfSnap.bosCount,
      chochCount: tfSnap.chochCount,
      latestBos: {
        direction: tfSnap.latestBosDirection,
        bar: tfSnap.latestBosBarIndex,
      },
      latestChoch: {
        direction: tfSnap.latestChochDirection,
        bar: tfSnap.latestChochBarIndex,
      },
      latestHighPair: tfSnap.latestHighPair,
      latestLowPair: tfSnap.latestLowPair,
      latestHighPairMetrics: tfSnap.latestHighPairMetrics,
      latestLowPairMetrics: tfSnap.latestLowPairMetrics,
      activeLegMetrics: tfSnap.activeLegMetrics,
      latestSpineHigh: tfSnap.latestSpineHigh,
      latestSpineLow: tfSnap.latestSpineLow,
      highStructureLabels: tfSnap.highStructureLabels,
      lowStructureLabels: tfSnap.lowStructureLabels,
      summaryLine: tfSnap.summaryLine,
      location,
    },
    trendDecision: {
      detectTrendResult: detectTrend([...msl.confirmedSwings]),
      protectedTrendContext: msl.protected.trendContext,
      explanationRule: buildTrendDecisionExplanation(tfSnap),
      prevHigh: prevHigh ? { bar: prevHigh.index, price: prevHigh.price } : null,
      lastHigh: lastHigh ? { bar: lastHigh.index, price: lastHigh.price } : null,
      prevLow: prevLow ? { bar: prevLow.index, price: prevLow.price } : null,
      lastLow: lastLow ? { bar: lastLow.index, price: lastLow.price } : null,
      highStructure: hiStruct,
      lowStructure: loStruct,
      lastConfirmedSwingType: lastSwing?.type ?? null,
      noteBosChoch:
        "Opportunity Radar trendContext is NOT assigned by the latest BOS/CHoCH event. Classified breaks are descriptive; trend is strictly detectTrend on swing sequence.",
    },
    shSlOrigin: {
      sh: {
        bar: spineHigh?.pivotIndex ?? location?.referenceShBar ?? -1,
        price: spineHigh?.price ?? location?.referenceSh ?? 0,
        source: "zigzag.externalStructure latest HIGH (MSL-9F chart spine)",
        zigzagLabel: spineHigh?.structureLabel ?? null,
      },
      sl: {
        bar: spineLow?.pivotIndex ?? location?.referenceSlBar ?? -1,
        price: spineLow?.price ?? location?.referenceSl ?? 0,
        source: "zigzag.externalStructure latest LOW (MSL-9F chart spine)",
        zigzagLabel: spineLow?.structureLabel ?? null,
      },
      locationClassification: location?.classification ?? null,
      slIsTrendInvalidation: false,
      slMeaning:
        "SL is the latest confirmed external zigzag spine low used for location banding (referenceSl). Price below SL => BELOW_STRUCTURE_RANGE; trend remains until detectTrend pattern changes (e.g. LH+LL+last LOW for BEARISH).",
    },
    swingSequenceLast50: swingSeq50,
    hhHlLhLlChronology: hhHlSeq,
    breakEventsLast10Each,
    breakEventsChronologicalAll: breakRows,
    microVsStructural: {
      latestHighPairBand: hiBand,
      latestLowPairBand: loBand,
      activeLegBand: legBand,
      last20SwingLabels: last20Labels,
      verdict: microVerdict,
      rationale: microRationale,
    },
    chartAlignment: {
      annotationMarkerBars: chartPlan.markers.map((m) => m.barIndex),
      latestHighPairBars: [
        tfSnap.latestHighPair?.previous.barIndex ?? null,
        tfSnap.latestHighPair?.latest.barIndex ?? null,
      ],
      latestLowPairBars: [
        tfSnap.latestLowPair?.previous.barIndex ?? null,
        tfSnap.latestLowPair?.latest.barIndex ?? null,
      ],
      spineShSlBars: [location?.referenceShBar ?? null, location?.referenceSlBar ?? null],
    },
    priceContext: {
      evaluationClose: candles4h[E]!.close,
      windowHigh,
      windowLow,
      approxMoveDescription: `Fetched ${candles4h.length}×4H window high≈${windowHigh.toFixed(1)} low≈${windowLow.toFixed(1)}; evaluation close=${candles4h[E]!.close.toFixed(1)}`,
    },
    counts: {
      confirmedSwings: msl.confirmedSwings.length,
      bos: tfSnap.bosCount,
      choch: tfSnap.chochCount,
      breakObservations: msl.break.breakObservations.length,
      latestPairHighBarDistance:
        tfSnap.latestHighPair?.latest.barIndex != null
          ? E - tfSnap.latestHighPair.latest.barIndex
          : null,
      latestPairLowBarDistance:
        tfSnap.latestLowPair?.latest.barIndex != null
          ? E - tfSnap.latestLowPair.latest.barIndex
          : null,
      activeLegBarDistance: tfSnap.activeLegMetrics?.bars ?? null,
    },
    classification: {
      primary,
      labels: classifications,
      rootCause,
    },
    evidence,
    recommendationNextResearch: [
      "Research-only UX: show detectTrend rule text adjacent to BOS/CHoCH counts to avoid implying breaks set trend.",
      "Compare external spine SH/SL vs latest HH/HL pair endpoints on 4H bearish visual windows (read-only replay).",
      "Do not change 2/2/14/0.3 until separate sensitivity study approves.",
    ],
    raw: {
      classifiedEvents: [...msl.break.classifiedEvents],
      confirmedSwings: [...msl.confirmedSwings],
    },
  };
}

export function formatBtc4hTrendDiagnosticMarkdown(
  r: Btc4hTrendDiagnosticReport
): string {
  const lines: string[] = [];
  lines.push("# BTCUSDT 4H Trend Context Diagnostic (READ-ONLY)");
  lines.push("");
  lines.push("## 1. Executive Summary");
  lines.push("");
  lines.push(
    `At **${r.evaluationTimeUtc}**, production OR pipeline on **${r.candleLimit}** closed 4H candles reports **trendContext=${r.snapshot4h.trendContext}** with **BOS=${r.counts.bos}** · **CHoCH=${r.counts.choch}**.`
  );
  lines.push("");
  lines.push(`**Root cause (code-backed):** ${r.classification.rootCause}`);
  lines.push("");
  lines.push(
    `**Classification:** **${r.classification.primary}** (${r.classification.labels.join(", ")})`
  );
  lines.push("");
  lines.push("## 2. Exact Trend Calculation Path");
  lines.push("");
  lines.push("| Step | File | Function | Input | Output |");
  lines.push("|---|---|---|---|---|");
  for (const p of r.codePath) {
    lines.push(
      `| ${p.step} | \`${p.file}\` | \`${p.function}\` | ${p.input} | ${p.output} |`
    );
  }
  lines.push("");
  lines.push("## 3. BTC 4H Snapshot");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(r.snapshot4h, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 4. Confirmed Swing Sequence (last 50)");
  lines.push("");
  lines.push("| Bar | Price | Type | Label | Previous bar | Previous price |");
  lines.push("|---:|---:|---|---|---:|---:|");
  for (const s of r.swingSequenceLast50) {
    lines.push(
      `| ${s.bar} | ${s.price.toFixed(2)} | ${s.swingType} | ${s.structureLabel} | ${s.previousBar ?? "—"} | ${s.previousPrice?.toFixed(2) ?? "—"} |`
    );
  }
  lines.push("");
  lines.push("## 5. Trend Decision Event");
  lines.push("");
  lines.push(`- Rule: \`${r.trendDecision.explanationRule}\``);
  lines.push(`- detectTrend: **${r.trendDecision.detectTrendResult}**`);
  lines.push(`- ${r.trendDecision.noteBosChoch}`);
  lines.push("");
  lines.push(
    `Previous high: bar ${r.trendDecision.prevHigh?.bar} @ ${r.trendDecision.prevHigh?.price}; Last high: bar ${r.trendDecision.lastHigh?.bar} @ ${r.trendDecision.lastHigh?.price} → **${r.trendDecision.highStructure}**`
  );
  lines.push(
    `Previous low: bar ${r.trendDecision.prevLow?.bar} @ ${r.trendDecision.prevLow?.price}; Last low: bar ${r.trendDecision.lastLow?.bar} @ ${r.trendDecision.lastLow?.price} → **${r.trendDecision.lowStructure}**`
  );
  lines.push(
    `Last confirmed swing type: **${r.trendDecision.lastConfirmedSwingType}** (required HIGH for BULLISH)`
  );
  lines.push("");
  lines.push("## 6. BOS / CHoCH Sequence");
  lines.push("");
  lines.push("Last 10 of each type (chronological merge):");
  lines.push("");
  lines.push("| Bar | Event | Ref bar | Ref price | Trigger close | Trend@event |");
  lines.push("|---:|---|---:|---:|---:|---|");
  for (const e of r.breakEventsLast10Each) {
    lines.push(
      `| ${e.bar} | ${e.event} | ${e.referenceBar} | ${e.referencePrice.toFixed(2)} | ${e.triggerClose?.toFixed(2) ?? "—"} | ${e.trendAtClassification} |`
    );
  }
  lines.push("");
  lines.push(
    "**Son BULLISH trendContext’i hangi event oluşturdu?** Trend, BOS/CHoCH sınıflandırmasından değil; son iki HIGH/LOW yapı etiketi ve son swing tipinden (`detectTrend`) oluşur. Son break olayları trend alanını güncellemez."
  );
  lines.push("");
  lines.push("## 7. SH / SL Origin");
  lines.push("");
  lines.push("```text");
  lines.push(
    `SH: bar=${r.shSlOrigin.sh.bar} price=${r.shSlOrigin.sh.price} label=${r.shSlOrigin.sh.zigzagLabel} source=${r.shSlOrigin.sh.source}`
  );
  lines.push(
    `SL: bar=${r.shSlOrigin.sl.bar} price=${r.shSlOrigin.sl.price} label=${r.shSlOrigin.sl.zigzagLabel} source=${r.shSlOrigin.sl.source}`
  );
  lines.push("```");
  lines.push("");
  lines.push("## 8. Current Price vs SL");
  lines.push("");
  lines.push(
    `Evaluation close **${r.priceContext.evaluationClose.toFixed(2)}** vs SL **${r.shSlOrigin.sl.price.toFixed(2)}** → location **${r.shSlOrigin.locationClassification}**.`
  );
  lines.push("");
  lines.push(
    `SL trend invalidation mı? **${r.shSlOrigin.slIsTrendInvalidation ? "Evet" : "Hayır"}** — ${r.shSlOrigin.slMeaning}`
  );
  lines.push("");
  lines.push("## 9. Latest Pair");
  lines.push("");
  lines.push(JSON.stringify(r.snapshot4h.latestHighPair, null, 2));
  lines.push(JSON.stringify(r.snapshot4h.latestLowPair, null, 2));
  lines.push("");
  lines.push("## 10. Active Leg");
  lines.push("");
  lines.push(JSON.stringify(r.snapshot4h.activeLegMetrics, null, 2));
  lines.push("");
  lines.push("## 11. Micro vs Structural Analysis");
  lines.push("");
  lines.push(`Verdict: **${r.microVsStructural.verdict}** — ${r.microVsStructural.rationale}`);
  lines.push("");
  lines.push("## 12. Candle Count / Lookback");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(r.lookback, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("Counts:");
  lines.push("```json");
  lines.push(JSON.stringify(r.counts, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("## 13. Root Cause");
  lines.push("");
  lines.push(r.classification.rootCause);
  lines.push("");
  lines.push("## 14. Classification A–E");
  lines.push("");
  lines.push(`Primary: **${r.classification.primary}**`);
  lines.push("");
  lines.push("## 15. Evidence");
  lines.push("");
  for (const e of r.evidence) {
    lines.push(`- ${e}`);
  }
  lines.push("");
  lines.push("## 16. Recommendation for Next Research");
  lines.push("");
  for (const x of r.recommendationNextResearch) {
    lines.push(`- ${x}`);
  }
  lines.push("");
  lines.push("---");
  lines.push("MSL IMPACT = NONE · DETECTOR IMPACT = NONE · LIFECYCLE IMPACT = NONE · UI IMPACT = NONE");
  return lines.join("\n");
}

export async function runBtc4hTrendDiagnosticLive(): Promise<Btc4hTrendDiagnosticReport> {
  const provider = new BinanceFuturesOhlcvProvider();
  const byTf = await fetchOpportunityRadarCandles(provider, "BTCUSDT");
  const candles4h = byTf["4H"];
  return buildBtc4hTrendDiagnosticFromCandles(
    candles4h,
    new Date().toISOString()
  );
}

export async function writeBtc4hTrendDiagnosticOutputs(
  report: Btc4hTrendDiagnosticReport
): Promise<void> {
  mkdirSync("out", { recursive: true });
  const jsonPath = join(process.cwd(), BTC_4H_TREND_DIAGNOSTIC_OUTPUT.json);
  const mdPath = join(process.cwd(), BTC_4H_TREND_DIAGNOSTIC_OUTPUT.md);
  const { raw, ...rest } = report;
  writeFileSync(
    jsonPath,
    JSON.stringify({ ...rest, raw }, null, 2),
    "utf8"
  );
  writeFileSync(mdPath, formatBtc4hTrendDiagnosticMarkdown(report), "utf8");
}

const isMain =
  typeof process !== "undefined" &&
  /opportunity-radar-btc-4h-trend-diagnostic\.ts$/i.test(process.argv[1] ?? "");

if (isMain) {
  runBtc4hTrendDiagnosticLive()
    .then(writeBtc4hTrendDiagnosticOutputs)
    .then(() => {
      console.log("Wrote", BTC_4H_TREND_DIAGNOSTIC_OUTPUT.md);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
