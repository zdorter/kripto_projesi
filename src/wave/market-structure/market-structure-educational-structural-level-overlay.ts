import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import type {
  BuildMarketStructureEducationalStructuralLevelOverlayInput,
  EducationalStructuralOverlayContextBadge,
  EducationalStructuralOverlayLevel,
  EducationalStructuralOverlayZone,
  MarketStructureEducationalStructuralLevelOverlay,
} from "./market-structure-educational-structural-level-overlay-types";
import {
  MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_RULE_ID,
  MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_SCHEMA_VERSION,
} from "./market-structure-educational-structural-level-overlay-types";
import {
  assertNoForbiddenEducationalStructuralLevelOverlayKeys,
  assertNoForbiddenEducationalStructuralLevelOverlayTokens,
} from "./market-structure-educational-structural-level-overlay-forbidden";
import type { ConfluenceSurfaceTimeframeSurface } from "./market-structure-descriptive-confluence-surface-types";
import type { ClassifiedStructureEvent } from "./market-structure-break-types";

const RESEARCH_FLAGS = [
  "EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY",
  "RESEARCH_ONLY",
  "NO_TRADING_SIGNAL",
  "NO_PREDICTION",
  "NO_AUTOMATED_TRADE",
] as const;

const MAX_LEVELS = 10;

function findTfSurface(
  surface: BuildMarketStructureEducationalStructuralLevelOverlayInput["structureSurface"],
  tf: string
): ConfluenceSurfaceTimeframeSurface | null {
  if (!surface) {
    return null;
  }
  const id = normalizeTimeframeId(tf);
  return surface.timeframeSurfaces.find((s) => normalizeTimeframeId(s.timeframeId) === id) ?? null;
}

function filterEventsAtOrBeforeE(
  events: readonly ClassifiedStructureEvent[],
  E: number
): ClassifiedStructureEvent[] {
  return events.filter((e) => e.triggerBarIndex <= E && e.knownAtBarIndex <= E);
}

function priceProximity(a: number, b: number): boolean {
  const mid = (Math.abs(a) + Math.abs(b)) / 2;
  const eps = Math.max(mid * 1e-4, 1e-8);
  return Math.abs(a - b) <= eps;
}

function tooltipFor(
  label: string,
  price: number | null,
  source: string,
  tf: string,
  status: string,
  barIndex: number | null
): string[] {
  const lines = [label, `Price: ${price ?? "—"}`, `Source: ${source}`, `TF: ${tf}`, `Status: ${status}`];
  if (barIndex != null) {
    lines.push(`Bar: ${barIndex}`);
  }
  return lines;
}

function pushLevel(
  list: EducationalStructuralOverlayLevel[],
  level: EducationalStructuralOverlayLevel
): void {
  list.push(level);
}

function dedupeAndCapLevels(
  levels: EducationalStructuralOverlayLevel[]
): EducationalStructuralOverlayLevel[] {
  const sorted = [...levels].sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    return a.id.localeCompare(b.id);
  });
  const kept: EducationalStructuralOverlayLevel[] = [];
  for (const level of sorted) {
    const levelPrice = level.price;
    if (levelPrice == null || !Number.isFinite(levelPrice)) {
      if (level.ambiguous) {
        kept.push(level);
      }
      continue;
    }
    const clash = kept.find((k) => k.price != null && priceProximity(k.price, levelPrice));
    if (clash) {
      continue;
    }
    kept.push(level);
    if (kept.filter((k) => k.price != null).length >= MAX_LEVELS) {
      break;
    }
  }
  return kept.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}

function spineAtE(
  chartOverlaySource: BuildMarketStructureEducationalStructuralLevelOverlayInput["chartOverlaySource"],
  tf: string,
  E: number
) {
  const slice = chartOverlaySource?.timeframes[normalizeTimeframeId(tf)];
  return (
    slice?.externalSpine
      .filter((p) => p.pivotIndex <= E)
      .map((p) => ({
        pivotIndex: p.pivotIndex,
        price: p.price,
        swingType: p.swingType,
        structureLabel: p.structureLabel,
      })) ?? []
  );
}

function latestSwing(
  spine: ReturnType<typeof spineAtE>,
  swingType: "HIGH" | "LOW"
): { barIndex: number; price: number; label: string | null } | null {
  const rows = spine
    .filter((p) => p.swingType === swingType)
    .sort((a, b) => b.pivotIndex - a.pivotIndex);
  const row = rows[0];
  if (!row) {
    return null;
  }
  return {
    barIndex: row.pivotIndex,
    price: row.price,
    label: row.structureLabel !== "UNKNOWN" ? row.structureLabel : null,
  };
}

function deriveMajorSupport(
  ltf: ConfluenceSurfaceTimeframeSurface | null,
  latestSl: ReturnType<typeof latestSwing>,
  chartTf: string
): {
  levels: EducationalStructuralOverlayLevel[];
} {
  const pl = ltf?.protected.protectedLows ?? [];
  const levels: EducationalStructuralOverlayLevel[] = [];
  if (pl.length > 1) {
    pushLevel(levels, {
      id: "major-support-ambiguous",
      kind: "MAJOR_SUPPORT",
      priority: 2,
      price: null,
      shortLabel: "ANA DESTEK",
      fullLabel: "ANA DESTEK · AMBIGUOUS",
      colorRole: "GREEN_SUPPORT",
      source: "Protected Low candidates",
      timeframeId: chartTf,
      status: "AMBIGUOUS",
      barIndex: null,
      ambiguous: true,
      tooltipLines: [
        "ANA DESTEK",
        "Status: AMBIGUOUS",
        ...pl.map((c, i) => `Candidate ${i + 1}: ${c.price} (${c.statusAtE})`),
      ],
    });
    for (const [i, c] of pl.entries()) {
      pushLevel(levels, {
        id: `pl-candidate-${i}`,
        kind: "PROTECTED_LOW",
        priority: 7,
        price: c.price,
        shortLabel: "PL",
        fullLabel: "PROTECTED LOW",
        colorRole: "GREEN_SUPPORT",
        source: "Protected Low",
        timeframeId: chartTf,
        status: c.statusAtE,
        barIndex: c.pivotIndex,
        ambiguous: true,
        tooltipLines: tooltipFor("PROTECTED LOW", c.price, "Protected Low", chartTf, c.statusAtE, c.pivotIndex),
      });
    }
    return { levels };
  }
  if (pl.length === 1) {
    const c = pl[0]!;
    pushLevel(levels, {
      id: "major-support",
      kind: "MAJOR_SUPPORT",
      priority: 2,
      price: c.price,
      shortLabel: "ANA DESTEK",
      fullLabel: "ANA DESTEK",
      colorRole: "GREEN_SUPPORT",
      source: "Protected Low",
      timeframeId: chartTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("ANA DESTEK", c.price, "Protected Low", chartTf, c.statusAtE, c.pivotIndex),
    });
    return { levels };
  }
  if (latestSl) {
    pushLevel(levels, {
      id: "major-support-sl",
      kind: "MAJOR_SUPPORT",
      priority: 2,
      price: latestSl.price,
      shortLabel: "ANA DESTEK",
      fullLabel: "ANA DESTEK",
      colorRole: "GREEN_SUPPORT",
      source: latestSl.label ? `Structure ${latestSl.label}` : "Structural low",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: latestSl.barIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("ANA DESTEK", latestSl.price, "Confirmed SL", chartTf, "CONFIRMED", latestSl.barIndex),
    });
  }
  return { levels };
}

function deriveMajorResistance(
  ltf: ConfluenceSurfaceTimeframeSurface | null,
  latestSh: ReturnType<typeof latestSwing>,
  chartTf: string
): { levels: EducationalStructuralOverlayLevel[] } {
  const ph = ltf?.protected.protectedHighs ?? [];
  const levels: EducationalStructuralOverlayLevel[] = [];
  if (ph.length > 1) {
    pushLevel(levels, {
      id: "major-resistance-ambiguous",
      kind: "MAJOR_RESISTANCE",
      priority: 3,
      price: null,
      shortLabel: "ANA DİRENÇ",
      fullLabel: "ANA DİRENÇ · AMBIGUOUS",
      colorRole: "RED_RESISTANCE",
      source: "Protected High candidates",
      timeframeId: chartTf,
      status: "AMBIGUOUS",
      barIndex: null,
      ambiguous: true,
      tooltipLines: [
        "ANA DİRENÇ",
        "Status: AMBIGUOUS",
        ...ph.map((c, i) => `Candidate ${i + 1}: ${c.price} (${c.statusAtE})`),
      ],
    });
    for (const [i, c] of ph.entries()) {
      pushLevel(levels, {
        id: `ph-candidate-${i}`,
        kind: "PROTECTED_HIGH",
        priority: 6,
        price: c.price,
        shortLabel: "PH",
        fullLabel: "PROTECTED HIGH",
        colorRole: "RED_RESISTANCE",
        source: "Protected High",
        timeframeId: chartTf,
        status: c.statusAtE,
        barIndex: c.pivotIndex,
        ambiguous: true,
        tooltipLines: tooltipFor("PROTECTED HIGH", c.price, "Protected High", chartTf, c.statusAtE, c.pivotIndex),
      });
    }
    return { levels };
  }
  if (ph.length === 1) {
    const c = ph[0]!;
    pushLevel(levels, {
      id: "major-resistance",
      kind: "MAJOR_RESISTANCE",
      priority: 3,
      price: c.price,
      shortLabel: "ANA DİRENÇ",
      fullLabel: "ANA DİRENÇ",
      colorRole: "RED_RESISTANCE",
      source: "Protected High",
      timeframeId: chartTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("ANA DİRENÇ", c.price, "Protected High", chartTf, c.statusAtE, c.pivotIndex),
    });
    return { levels };
  }
  if (latestSh) {
    pushLevel(levels, {
      id: "major-resistance-sh",
      kind: "MAJOR_RESISTANCE",
      priority: 3,
      price: latestSh.price,
      shortLabel: "ANA DİRENÇ",
      fullLabel: "ANA DİRENÇ",
      colorRole: "RED_RESISTANCE",
      source: latestSh.label ? `Structure ${latestSh.label}` : "Structural high",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: latestSh.barIndex,
      ambiguous: false,
      tooltipLines: tooltipFor(
        "ANA DİRENÇ",
        latestSh.price,
        "Confirmed SH",
        chartTf,
        "CONFIRMED",
        latestSh.barIndex
      ),
    });
  }
  return { levels };
}

function deriveHtfHighLow(
  htfSurface: ConfluenceSurfaceTimeframeSurface | null,
  htfSpine: ReturnType<typeof spineAtE>,
  htfTf: string
): { high: EducationalStructuralOverlayLevel | null; low: EducationalStructuralOverlayLevel | null } {
  const ph = htfSurface?.protected.protectedHighs ?? [];
  const pl = htfSurface?.protected.protectedLows ?? [];
  let high: EducationalStructuralOverlayLevel | null = null;
  let low: EducationalStructuralOverlayLevel | null = null;

  if (ph.length === 1) {
    const c = ph[0]!;
    high = {
      id: "htf-high",
      kind: "HTF_HIGH",
      priority: 4,
      price: c.price,
      shortLabel: "HTF HIGH",
      fullLabel: "HTF HIGH",
      colorRole: "BLUE_HTF_NEUTRAL",
      source: "HTF Protected High",
      timeframeId: htfTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("HTF HIGH", c.price, "HTF Protected High", htfTf, c.statusAtE, c.pivotIndex),
    };
  } else {
    const sh = latestSwing(htfSpine, "HIGH");
    if (sh) {
      high = {
        id: "htf-high",
        kind: "HTF_HIGH",
        priority: 4,
        price: sh.price,
        shortLabel: "HTF HIGH",
        fullLabel: "HTF HIGH",
        colorRole: "BLUE_HTF_NEUTRAL",
        source: sh.label ? `HTF ${sh.label}` : "HTF structural high",
        timeframeId: htfTf,
        status: "CONFIRMED",
        barIndex: sh.barIndex,
        ambiguous: false,
        tooltipLines: tooltipFor("HTF HIGH", sh.price, "HTF structure", htfTf, "CONFIRMED", sh.barIndex),
      };
    }
  }

  if (pl.length === 1) {
    const c = pl[0]!;
    low = {
      id: "htf-low",
      kind: "HTF_LOW",
      priority: 5,
      price: c.price,
      shortLabel: "HTF LOW",
      fullLabel: "HTF LOW",
      colorRole: "BLUE_HTF_NEUTRAL",
      source: "HTF Protected Low",
      timeframeId: htfTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("HTF LOW", c.price, "HTF Protected Low", htfTf, c.statusAtE, c.pivotIndex),
    };
  } else {
    const sl = latestSwing(htfSpine, "LOW");
    if (sl) {
      low = {
        id: "htf-low",
        kind: "HTF_LOW",
        priority: 5,
        price: sl.price,
        shortLabel: "HTF LOW",
        fullLabel: "HTF LOW",
        colorRole: "BLUE_HTF_NEUTRAL",
        source: sl.label ? `HTF ${sl.label}` : "HTF structural low",
        timeframeId: htfTf,
        status: "CONFIRMED",
        barIndex: sl.barIndex,
        ambiguous: false,
        tooltipLines: tooltipFor("HTF LOW", sl.price, "HTF structure", htfTf, "CONFIRMED", sl.barIndex),
      };
    }
  }

  return { high, low };
}

function protectedSingles(
  ltf: ConfluenceSurfaceTimeframeSurface | null,
  chartTf: string,
  majorAlready: { hasPh: boolean; hasPl: boolean }
): EducationalStructuralOverlayLevel[] {
  const levels: EducationalStructuralOverlayLevel[] = [];
  const ph = ltf?.protected.protectedHighs ?? [];
  const pl = ltf?.protected.protectedLows ?? [];
  if (ph.length === 1 && !majorAlready.hasPh) {
    const c = ph[0]!;
    pushLevel(levels, {
      id: "protected-high",
      kind: "PROTECTED_HIGH",
      priority: 6,
      price: c.price,
      shortLabel: "PH",
      fullLabel: "PROTECTED HIGH",
      colorRole: "RED_RESISTANCE",
      source: "Protected High",
      timeframeId: chartTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("PH", c.price, "Protected High", chartTf, c.statusAtE, c.pivotIndex),
    });
  }
  if (pl.length === 1 && !majorAlready.hasPl) {
    const c = pl[0]!;
    pushLevel(levels, {
      id: "protected-low",
      kind: "PROTECTED_LOW",
      priority: 7,
      price: c.price,
      shortLabel: "PL",
      fullLabel: "PROTECTED LOW",
      colorRole: "GREEN_SUPPORT",
      source: "Protected Low",
      timeframeId: chartTf,
      status: c.statusAtE,
      barIndex: c.pivotIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("PL", c.price, "Protected Low", chartTf, c.statusAtE, c.pivotIndex),
    });
  }
  return levels;
}

export function buildMarketStructureEducationalStructuralLevelOverlay(
  input: BuildMarketStructureEducationalStructuralLevelOverlayInput
): MarketStructureEducationalStructuralLevelOverlay {
  const E = input.evaluationBarIndex;
  const chartTf = normalizeTimeframeId(input.chartTimeframeId ?? "1H");
  const ltfTf = normalizeTimeframeId(input.ltfTimeframeId ?? "1H");
  const htfTf = normalizeTimeframeId(input.htfTimeframeId ?? "4H");

  const ltfSurface = findTfSurface(input.structureSurface, ltfTf);
  const htfSurface = findTfSurface(input.structureSurface, htfTf);
  const ltfSpine = spineAtE(input.chartOverlaySource, chartTf, E);
  const htfSpine = spineAtE(input.chartOverlaySource, htfTf, E);

  const latestSh = latestSwing(ltfSpine, "HIGH");
  const latestSl = latestSwing(ltfSpine, "LOW");

  const levels: EducationalStructuralOverlayLevel[] = [];
  const zones: EducationalStructuralOverlayZone[] = [];
  const limitations = [
    "Educational structural level overlay is descriptive only. Colors are not trade direction.",
  ];
  const unresolved: string[] = [];

  if (chartTf !== "1H") {
    unresolved.push("Educational structural level overlay targets 1H chart timeframe.");
  }

  const ms = input.decisionContext?.marketState;

  if (input.evaluationPrice != null && Number.isFinite(input.evaluationPrice)) {
    pushLevel(levels, {
      id: "current-price",
      kind: "CURRENT",
      priority: 1,
      price: input.evaluationPrice,
      shortLabel: "CURRENT",
      fullLabel: "CURRENT PRICE",
      colorRole: "NEUTRAL_META",
      source: "Evaluation close",
      timeframeId: chartTf,
      status: "EVALUATION",
      barIndex: E,
      ambiguous: false,
      tooltipLines: tooltipFor(
        "CURRENT",
        input.evaluationPrice,
        "Evaluation close",
        chartTf,
        "EVALUATION",
        E
      ),
    });
  }

  const majorSupport = deriveMajorSupport(ltfSurface, latestSl, chartTf);
  levels.push(...majorSupport.levels);
  const majorResistance = deriveMajorResistance(ltfSurface, latestSh, chartTf);
  levels.push(...majorResistance.levels);

  const htfBounds = deriveHtfHighLow(htfSurface, htfSpine, htfTf);
  if (htfBounds.high) {
    levels.push(htfBounds.high);
  }
  if (htfBounds.low) {
    levels.push(htfBounds.low);
  }

  const phCount = ltfSurface?.protected.protectedHighs.length ?? 0;
  const plCount = ltfSurface?.protected.protectedLows.length ?? 0;
  levels.push(
    ...protectedSingles(ltfSurface, chartTf, {
      hasPh: phCount === 1,
      hasPl: plCount === 1,
    })
  );

  if (latestSh) {
    pushLevel(levels, {
      id: "major-sh",
      kind: "SH",
      priority: 8,
      price: latestSh.price,
      shortLabel: "SH",
      fullLabel: "SWING HIGH",
      colorRole: "RED_RESISTANCE",
      source: latestSh.label ?? "Structure high",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: latestSh.barIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("SH", latestSh.price, "Structure high", chartTf, "CONFIRMED", latestSh.barIndex),
    });
  }
  if (latestSl) {
    pushLevel(levels, {
      id: "major-sl",
      kind: "SL",
      priority: 8,
      price: latestSl.price,
      shortLabel: "SL",
      fullLabel: "SWING LOW",
      colorRole: "GREEN_SUPPORT",
      source: latestSl.label ?? "Structure low",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: latestSl.barIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("SL", latestSl.price, "Structure low", chartTf, "CONFIRMED", latestSl.barIndex),
    });
  }

  const structure = ltfSurface?.structure;
  const bos = structure ? filterEventsAtOrBeforeE(structure.bosEvents, E) : [];
  const choch = structure ? filterEventsAtOrBeforeE(structure.chochEvents, E) : [];
  const lastBos = bos[bos.length - 1];
  if (lastBos) {
    pushLevel(levels, {
      id: "last-bos",
      kind: lastBos.direction === "UP" ? "BOS_UP" : "BOS_DOWN",
      priority: 9,
      price: lastBos.referencePrice,
      shortLabel: lastBos.direction === "UP" ? "BOS UP" : "BOS DOWN",
      fullLabel: lastBos.direction === "UP" ? "BOS UP" : "BOS DOWN",
      colorRole: lastBos.direction === "UP" ? "GREEN_SUPPORT" : "RED_RESISTANCE",
      source: "BOS event",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: lastBos.triggerBarIndex,
      ambiguous: false,
      tooltipLines: tooltipFor(
        lastBos.direction === "UP" ? "BOS UP" : "BOS DOWN",
        lastBos.referencePrice,
        "BOS read-model",
        chartTf,
        "CONFIRMED",
        lastBos.triggerBarIndex
      ),
    });
  }
  const lastChoch = choch[choch.length - 1];
  if (lastChoch) {
    pushLevel(levels, {
      id: "last-choch",
      kind: "CHOCH",
      priority: 9,
      price: lastChoch.referencePrice,
      shortLabel: "CHoCH",
      fullLabel: "CHoCH",
      colorRole: "NEUTRAL_META",
      source: "CHoCH event",
      timeframeId: chartTf,
      status: "CONFIRMED",
      barIndex: lastChoch.triggerBarIndex,
      ambiguous: false,
      tooltipLines: tooltipFor(
        "CHoCH",
        lastChoch.referencePrice,
        "CHoCH read-model",
        chartTf,
        "CONFIRMED",
        lastChoch.triggerBarIndex
      ),
    });
  }

  const bsl = ltfSurface?.liquidity.bslCandidates.filter((c) => c.knownAtBarIndex <= E) ?? [];
  const ssl = ltfSurface?.liquidity.sslCandidates.filter((c) => c.knownAtBarIndex <= E) ?? [];
  const lastBsl = [...bsl].sort((a, b) => b.knownAtBarIndex - a.knownAtBarIndex)[0];
  const lastSsl = [...ssl].sort((a, b) => b.knownAtBarIndex - a.knownAtBarIndex)[0];
  if (lastBsl) {
    pushLevel(levels, {
      id: "bsl",
      kind: "BSL",
      priority: 10,
      price: lastBsl.price,
      shortLabel: "BSL",
      fullLabel: "BSL",
      colorRole: "RED_RESISTANCE",
      source: "Liquidity reference",
      timeframeId: chartTf,
      status: lastBsl.statusAtE,
      barIndex: lastBsl.knownAtBarIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("BSL", lastBsl.price, "Liquidity reference", chartTf, lastBsl.statusAtE, null),
    });
  }
  if (lastSsl) {
    pushLevel(levels, {
      id: "ssl",
      kind: "SSL",
      priority: 10,
      price: lastSsl.price,
      shortLabel: "SSL",
      fullLabel: "SSL",
      colorRole: "GREEN_SUPPORT",
      source: "Liquidity reference",
      timeframeId: chartTf,
      status: lastSsl.statusAtE,
      barIndex: lastSsl.knownAtBarIndex,
      ambiguous: false,
      tooltipLines: tooltipFor("SSL", lastSsl.price, "Liquidity reference", chartTf, lastSsl.statusAtE, null),
    });
  }

  if (
    htfBounds.high?.price != null &&
    htfBounds.low?.price != null &&
    htfBounds.high.price > htfBounds.low.price
  ) {
    zones.push({
      id: "htf-structural-range",
      kind: "HTF_STRUCTURAL_RANGE",
      topPrice: htfBounds.high.price,
      bottomPrice: htfBounds.low.price,
      shortLabel: "HTF RANGE",
      colorRole: "BLUE_HTF_NEUTRAL",
    });
  }

  const contextBadge: EducationalStructuralOverlayContextBadge = {
    htfTimeframeId: htfTf,
    ltfTimeframeId: ltfTf,
    htfTrendLabel: ms?.htfTrend ?? null,
    ltfTrendLabel: ms?.ltfTrend ?? null,
    disclaimer: "STRUCTURAL LEVELS · EDUCATIONAL ONLY",
  };

  const finalLevels = dedupeAndCapLevels(levels);

  const result: MarketStructureEducationalStructuralLevelOverlay = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_EDUCATIONAL_STRUCTURAL_LEVEL_OVERLAY_RULE_ID,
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
    contextBadge,
    levels: finalLevels,
    zones,
    colorSemantics: {
      greenSupportMeans: "Bullish/supporting structural reference",
      redResistanceMeans: "Bearish/resistance structural reference",
      blueHtfMeans: "HTF neutral structural reference",
      notTradeDirection: true,
    },
  };

  assertNoForbiddenEducationalStructuralLevelOverlayKeys(result);
  assertNoForbiddenEducationalStructuralLevelOverlayTokens(JSON.stringify(result));

  return result;
}
