import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import type {
  BuildMarketStructureEducationalElliottFibonacciContextInput,
  EducationalElliottCount,
  EducationalElliottFibTimeframeContext,
  EducationalElliottInvalidation,
  EducationalElliottSection,
  EducationalElliottWaveLeg,
  EducationalFibAnchor,
  EducationalFibonacciSection,
  EducationalFibLevel,
  EducationalFibStructureOverlap,
  HtfLtfElliottRelation,
  MarketStructureEducationalElliottFibonacciContext,
} from "./market-structure-educational-elliott-fibonacci-context-types";
import {
  MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_SCHEMA_VERSION,
} from "./market-structure-educational-elliott-fibonacci-context-types";
import {
  assertNoForbiddenEducationalElliottFibonacciContextKeys,
  assertNoForbiddenEducationalElliottFibonacciContextTokens,
} from "./market-structure-educational-elliott-fibonacci-context-forbidden";
import type { MarketStructureEducationalStructuralLevelOverlay } from "./market-structure-educational-structural-level-overlay-types";
import { pickEducationalFibonacciAnchorForTimeframe } from "./market-structure-educational-fibonacci-anchor-tuning";
import type { ChartOverlayTimeframeSliceV1 } from "./market-structure-chart-overlay-types";

const RESEARCH_FLAGS = [
  "EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
  "NO_AUTOMATED_TRADE",
] as const;

const RETRACE_RATIOS = [0.236, 0.382, 0.5, 0.618, 0.786, 1.0] as const;
const EXTENSION_RATIOS = [1.272, 1.618] as const;

type SpinePivot = {
  pivotIndex: number;
  price: number;
  swingType: string;
  structureLabel: string;
};

function spineAtE(
  chartOverlaySource: BuildMarketStructureEducationalElliottFibonacciContextInput["chartOverlaySource"],
  tf: string,
  E: number,
  windowStart: number
): SpinePivot[] {
  const slice = chartOverlaySource?.timeframes[normalizeTimeframeId(tf)];
  return (
    slice?.externalSpine
      .filter((p) => p.pivotIndex <= E && p.pivotIndex >= windowStart)
      .map((p) => ({
        pivotIndex: p.pivotIndex,
        price: p.price,
        swingType: p.swingType,
        structureLabel: p.structureLabel,
      }))
      .sort((a, b) => a.pivotIndex - b.pivotIndex) ?? []
  );
}

function priceProximity(a: number, b: number): boolean {
  const mid = (Math.abs(a) + Math.abs(b)) / 2;
  return Math.abs(a - b) <= Math.max(mid * 1e-4, 1e-8);
}

function retracePrice(
  direction: "UP" | "DOWN",
  start: number,
  end: number,
  ratio: number
): number {
  const range = Math.abs(end - start);
  if (direction === "UP") {
    return end - range * ratio;
  }
  return end + range * ratio;
}

function extensionPrice(direction: "UP" | "DOWN", start: number, end: number, ratio: number): number {
  const range = Math.abs(end - start);
  if (direction === "UP") {
    return end + range * (ratio - 1);
  }
  return end - range * (ratio - 1);
}

function buildFibSection(
  anchor: EducationalFibAnchor | null,
  overlay: MarketStructureEducationalStructuralLevelOverlay | null | undefined,
  evaluationPrice: number | null,
  selectionMeta: {
    fibonacciEstablished: boolean;
    fibonacciStatusNote: string | null;
    microSwingRejected: boolean;
  }
): EducationalFibonacciSection {
  const emptyFib: EducationalFibonacciSection = {
    anchor: selectionMeta.fibonacciEstablished ? anchor : null,
    retracementLevels: [],
    extensionLevels: [],
    structureOverlaps: [],
    currentPriceRegionNote: null,
    fibonacciEstablished: selectionMeta.fibonacciEstablished,
    fibonacciStatusNote: selectionMeta.fibonacciStatusNote,
    microSwingRejected: selectionMeta.microSwingRejected,
  };
  if (
    !anchor ||
    anchor.endPrice === anchor.startPrice ||
    anchor.status !== "MEANINGFUL_COMPLETED_SWING" ||
    !selectionMeta.fibonacciEstablished
  ) {
    return emptyFib;
  }
  const retracementLevels: EducationalFibLevel[] = RETRACE_RATIOS.map((ratio) => ({
    ratio,
    price: retracePrice(anchor.direction, anchor.startPrice, anchor.endPrice, ratio),
    label: `${ratio}`,
    status: "EDUCATIONAL_REFERENCE",
    kind: "RETRACEMENT",
  }));
  const extensionLevels: EducationalFibLevel[] = [];
  if (Math.abs(anchor.endPrice - anchor.startPrice) > 0) {
    for (const ratio of EXTENSION_RATIOS) {
      extensionLevels.push({
        ratio,
        price: extensionPrice(anchor.direction, anchor.startPrice, anchor.endPrice, ratio),
        label: `${ratio}`,
        status: "EDUCATIONAL_REFERENCE",
        kind: "EXTENSION",
      });
    }
  }
  const structureOverlaps: EducationalFibStructureOverlap[] = [];
  const refs =
    overlay?.levels.filter((l) => l.price != null && l.kind !== "CURRENT") ?? [];
  for (const fib of retracementLevels) {
    for (const ref of refs) {
      if (priceProximity(fib.price, ref.price!)) {
        structureOverlaps.push({
          ratio: fib.ratio,
          fibPrice: fib.price,
          structureLabel: ref.shortLabel,
          structurePrice: ref.price!,
          note: `${fib.ratio} retracement overlaps with ${ref.fullLabel} reference`,
        });
      }
    }
  }
  let currentPriceRegionNote: string | null = null;
  if (evaluationPrice != null) {
    const sorted = [...retracementLevels].sort(
      (a, b) => Math.abs(a.price - evaluationPrice) - Math.abs(b.price - evaluationPrice)
    );
    const nearest = sorted[0];
    if (nearest) {
      currentPriceRegionNote = `Evaluation price is nearest the ${nearest.ratio} educational retracement region (descriptive only).`;
    }
  }
  return {
    anchor,
    retracementLevels,
    extensionLevels,
    structureOverlaps,
    currentPriceRegionNote,
    fibonacciEstablished: true,
    fibonacciStatusNote: anchor.educationalNote ?? null,
    microSwingRejected: selectionMeta.microSwingRejected,
  };
}

function buildElliottCounts(spine: SpinePivot[]): EducationalElliottCount[] {
  if (spine.length < 3) {
    return [
      {
        countKind: "PRIMARY_POSSIBLE",
        label: "PRIMARY POSSIBLE COUNT",
        waves: [],
        status: "UNRESOLVED",
      },
    ];
  }
  const recent = spine.slice(-6);
  const primaryWaves: EducationalElliottWaveLeg[] = [];
  const impulseLabels = ["Possible Wave 1", "Possible Wave 2", "Possible Wave 3", "Possible Wave 4", "Possible Wave 5"];
  for (let i = 0; i < recent.length - 1 && i < impulseLabels.length; i++) {
    const a = recent[i]!;
    const b = recent[i + 1]!;
    primaryWaves.push({
      label: impulseLabels[i]!,
      waveType: i % 2 === 0 ? "IMPULSE" : "CORRECTIVE",
      startBarIndex: a.pivotIndex,
      endBarIndex: b.pivotIndex,
      startPrice: a.price,
      endPrice: b.price,
      direction: b.price >= a.price ? "UP" : "DOWN",
      confidenceStatus: "POSSIBLE",
      status: "POSSIBLE",
      notes: [`${a.structureLabel} → ${b.structureLabel} segment (descriptive)`],
    });
  }
  const altWaves: EducationalElliottWaveLeg[] = [];
  const abc = recent.slice(-4);
  const abcLabels = ["Possible A", "Possible B", "Possible C"];
  for (let i = 0; i < abc.length - 1 && i < abcLabels.length; i++) {
    const a = abc[i]!;
    const b = abc[i + 1]!;
    altWaves.push({
      label: abcLabels[i]!,
      waveType: "CORRECTIVE",
      startBarIndex: a.pivotIndex,
      endBarIndex: b.pivotIndex,
      startPrice: a.price,
      endPrice: b.price,
      direction: b.price >= a.price ? "UP" : "DOWN",
      confidenceStatus: "ALTERNATIVE",
      status: "ALTERNATIVE",
      notes: ["Alternative corrective interpretation"],
    });
  }
  return [
    {
      countKind: "PRIMARY_POSSIBLE",
      label: "PRIMARY POSSIBLE COUNT",
      waves: primaryWaves,
      status: primaryWaves.length ? "POSSIBLE" : "UNRESOLVED",
    },
    {
      countKind: "ALTERNATIVE_POSSIBLE",
      label: "ALTERNATIVE COUNT",
      waves: altWaves,
      status: altWaves.length ? "ALTERNATIVE" : "UNRESOLVED",
    },
  ];
}

function buildElliottInvalidation(
  counts: readonly EducationalElliottCount[],
  anchor: EducationalFibAnchor | null
): EducationalElliottInvalidation | null {
  const w1 = counts[0]?.waves[0];
  const w2 = counts[0]?.waves[1];
  if (w1 && w2 && anchor?.direction === "UP") {
    return {
      educationalInvalidation: true,
      description:
        "Under this possible count, if price moves below the Possible Wave 1 origin, the primary interpretation may need reassessment (educational only).",
      referencePrice: w1.startPrice,
      referenceBarIndex: w1.startBarIndex,
    };
  }
  if (w1 && anchor?.direction === "DOWN") {
    return {
      educationalInvalidation: true,
      description:
        "Under this possible count, if price moves above the Possible Wave 1 origin, the primary interpretation may need reassessment (educational only).",
      referencePrice: w1.startPrice,
      referenceBarIndex: w1.startBarIndex,
    };
  }
  return null;
}

function structureRelationshipNotes(
  counts: readonly EducationalElliottCount[],
  input: BuildMarketStructureEducationalElliottFibonacciContextInput
): string[] {
  const notes: string[] = [];
  const w3 = counts[0]?.waves[2];
  if (w3?.direction === "UP") {
    notes.push("Possible Wave 3 context: structural expansion segment (descriptive, not a signal).");
  }
  const bos = input.educationalStructuralLevelOverlay?.levels.find(
    (l) => l.kind === "BOS_UP" || l.kind === "BOS_DOWN"
  );
  if (bos && w3) {
    notes.push(
      `Possible Wave 3 context may be discussed alongside ${bos.shortLabel} structural reference (descriptive).`
    );
  }
  const choch = input.educationalStructuralLevelOverlay?.levels.find((l) => l.kind === "CHOCH");
  if (choch) {
    notes.push(
      "Possible corrective context: CHoCH may indicate the current Elliott interpretation should be reassessed (descriptive)."
    );
  }
  return notes;
}

function compareHtfLtf(
  ltf: EducationalElliottSection,
  htf: EducationalElliottSection | null
): HtfLtfElliottRelation {
  if (!htf) {
    return "NOT_AVAILABLE";
  }
  const lDir = ltf.counts[0]?.waves[0]?.direction ?? null;
  const hDir = htf.counts[0]?.waves[0]?.direction ?? null;
  if (!lDir || !hDir) {
    return "UNRESOLVED";
  }
  return lDir === hDir ? "ALIGNED" : "DIFFERENT";
}

function buildTfContext(
  tf: string,
  E: number,
  windowStart: number,
  input: BuildMarketStructureEducationalElliottFibonacciContextInput
): EducationalElliottFibTimeframeContext {
  const slice: ChartOverlayTimeframeSliceV1 | undefined =
    input.chartOverlaySource?.timeframes[normalizeTimeframeId(tf)];
  const evalBar = slice?.evaluationBarIndex ?? E;
  const htfTf = normalizeTimeframeId(input.htfTimeframeId ?? "4H");
  const winStart =
    normalizeTimeframeId(tf) === htfTf && slice
      ? Math.max(0, evalBar - Math.min(slice.candles.length, 120) + 1)
      : windowStart;
  const spine = spineAtE(input.chartOverlaySource, tf, evalBar, winStart);
  const tuning = pickEducationalFibonacciAnchorForTimeframe({
    slice,
    evaluationBarIndex: evalBar,
    windowStart: winStart,
  });
  const selection = tuning.legacySelection;
  const anchor = tuning.applyTunedToProduction ? tuning.tunedAnchor : tuning.legacyAnchor;
  const fibonacciEstablished = anchor != null && anchor.status === "MEANINGFUL_COMPLETED_SWING";
  const fibonacciStatusNote = fibonacciEstablished
    ? (anchor.educationalNote ?? null)
    : selection.educationalNote ??
      "NOT ESTABLISHED — Meaningful completed swing not available.";
  const fibonacci = buildFibSection(anchor, input.educationalStructuralLevelOverlay, input.evaluationPrice, {
    fibonacciEstablished,
    fibonacciStatusNote,
    microSwingRejected: selection.microSwingRejected,
  });
  const counts = buildElliottCounts(spine);
  const elliott: EducationalElliottSection = {
    counts,
    structureRelationshipNotes: structureRelationshipNotes(counts, input),
    educationalInvalidation: buildElliottInvalidation(counts, anchor),
    htfLtfRelation: "UNRESOLVED",
  };
  return { timeframeId: tf, fibonacci, elliott };
}

export function buildMarketStructureEducationalElliottFibonacciContext(
  input: BuildMarketStructureEducationalElliottFibonacciContextInput
): MarketStructureEducationalElliottFibonacciContext {
  const E = input.evaluationBarIndex;
  const chartTf = normalizeTimeframeId(input.chartTimeframeId ?? "1H");
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId ?? "1H");
  const htfTf = normalizeTimeframeId(input.htfTimeframeId ?? "4H");
  const windowStart = Math.max(0, E - (input.educationalOhlcvWindow?.windowSizeReturned ?? 50) + 1);

  const limitations = [
    "Elliott and Fibonacci context is educational and descriptive only.",
    "Levels are not entry, exit, take-profit, or prediction targets.",
  ];
  const unresolved: string[] = [];
  if (chartTf !== "1H") {
    unresolved.push("Educational Elliott/Fibonacci context targets 1H chart timeframe.");
  }
  if (!input.educationalOhlcvWindow) {
    unresolved.push("Educational OHLCV window unavailable.");
  }

  const ltf = buildTfContext(ltfTf, E, windowStart, input);
  const htfSlice = input.chartOverlaySource?.timeframes[htfTf];
  const htf =
    htfSlice != null
      ? buildTfContext(htfTf, htfSlice.evaluationBarIndex, Math.max(0, htfSlice.evaluationBarIndex - 120), input)
      : null;

  const relation = compareHtfLtf(ltf.elliott, htf?.elliott ?? null);
  ltf.elliott = { ...ltf.elliott, htfLtfRelation: relation };
  if (htf) {
    htf.elliott = { ...htf.elliott, htfLtfRelation: relation };
  }

  const ms = input.decisionContext?.marketState;
  const loc = input.marketLocation?.locationComparisonNote ?? null;
  const primary = ltf.elliott.counts.find((c) => c.countKind === "PRIMARY_POSSIBLE");
  const alt = ltf.elliott.counts.find((c) => c.countKind === "ALTERNATIVE_POSSIBLE");

  const whatIfNotes: string[] = [];
  if (ltf.elliott.educationalInvalidation) {
    whatIfNotes.push(ltf.elliott.educationalInvalidation.description);
  }
  whatIfNotes.push(
    "Possible Wave 2 context: price remaining above the relevant structural low is one educational reading (not a trade rule)."
  );
  if (input.educationalStructuralLevelOverlay?.levels.some((l) => l.kind === "BOS_UP")) {
    whatIfNotes.push(
      "Possible Wave 3 context: new structural expansion / BOS may support this interpretation (descriptive only)."
    );
  }

  const result: MarketStructureEducationalElliottFibonacciContext = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_FIBONACCI_CONTEXT_RULE_ID,
    symbol: input.symbol,
    evaluation: {
      evaluationBarIndex: E,
      evaluationTime: input.evaluationTime,
      evaluationPrice: input.evaluationPrice,
    },
    timeframe: {
      chartTimeframe: chartTf,
      htfTimeframe: htfTf,
      ltfTimeframe: ltfTf,
    },
    researchFlags: [...RESEARCH_FLAGS],
    limitations,
    unresolved,
    ltf,
    htf,
    summaryPanel: {
      currentStructureLines: [
        ms?.htfTrend ? `HTF: ${ms.htfTrend}` : "HTF: —",
        ms?.ltfTrend ? `LTF: ${ms.ltfTrend}` : "LTF: —",
      ],
      marketLocationLine: loc,
      fibonacciSummary: ltf.fibonacci.fibonacciEstablished && ltf.fibonacci.anchor
        ? `Anchor (${ltf.fibonacci.anchor.source}): ${ltf.fibonacci.anchor.direction === "UP" ? "Confirmed swing low → confirmed swing high" : "Confirmed swing high → confirmed swing low"}`
        : ltf.fibonacci.fibonacciStatusNote,
      elliottPrimarySummary: primary?.waves.length
        ? primary.waves.map((w) => w.label.replace("Possible Wave ", "")).join(" → ")
        : null,
      elliottAlternativeSummary: alt?.waves.length
        ? alt.waves.map((w) => w.label.replace("Possible ", "")).join(" → ")
        : null,
      structuralObservation: ltf.fibonacci.structureOverlaps[0]?.note ?? null,
      whatIfNotes,
      disclaimer: "DESCRIPTIVE ONLY · NOT A PREDICTION · NOT A TRADE SIGNAL",
    },
    descriptiveOnly: true,
    noPrediction: true,
    noTradingSignal: true,
  };

  assertNoForbiddenEducationalElliottFibonacciContextKeys(result);
  assertNoForbiddenEducationalElliottFibonacciContextTokens(JSON.stringify(result));

  return result;
}
