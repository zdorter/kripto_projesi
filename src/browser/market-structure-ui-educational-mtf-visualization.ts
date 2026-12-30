import type { MarketStructureEducationalStructuralLevelOverlay } from "../wave/market-structure/market-structure-educational-structural-level-overlay-types";
import type { MarketStructureEducationalStructuralChartAnnotation } from "../wave/market-structure/market-structure-educational-structural-chart-annotation-types";
import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import type { UiEducationalStructureOverlayVisibility } from "./market-structure-ui-educational-structural-level-overlay-types";
import {
  colorRoleToCss,
  formatHtfTrendBadgeText,
  formatLtfTrendBadgeText,
  formatLocationBadgeText,
  augmentSwingLevelsForChartDisplay,
  shortenOverlayLabel,
} from "./market-structure-ui-educational-structural-level-overlay";
import type {
  EducationalMtfVisualizationModel,
  UiEducationalMtfVisualizationVisibility,
} from "./market-structure-ui-educational-mtf-visualization-types";
import type { UiEducationalElliottFibonacciVisibility } from "./market-structure-ui-educational-elliott-fibonacci-context-types";

const HTF_KINDS = new Set([
  "HTF_HIGH",
  "HTF_LOW",
  "MAJOR_SUPPORT",
  "MAJOR_RESISTANCE",
]);
const LTF_KINDS = new Set(["SH", "SL", "BOS_UP", "BOS_DOWN", "CHOCH", "BSL", "SSL"]);
const PROTECTED_KINDS = new Set(["PROTECTED_HIGH", "PROTECTED_LOW"]);

export const EDUCATIONAL_MTF_SEMANTIC_GUARDS = {
  bullishIsNotLong: true,
  bearishIsNotShort: true,
  greenSupportIsNotLong: true,
  redResistanceIsNotShort: true,
  bosIsNotEntry: true,
  chochIsNotEntry: true,
  reviewIsNotTradeSignal: true,
} as const;

export function readEducationalMtfVisualizationVisibilityFromDom(): UiEducationalMtfVisualizationVisibility {
  const chk = (id: string, fallback: boolean) => {
    if (typeof document === "undefined") {
      return fallback;
    }
    const el = document.getElementById(id) as HTMLInputElement | null;
    return el ? el.checked : fallback;
  };
  const master = chk("msl-edu-mtf-master", false);
  return {
    masterEnabled: master,
    htfLevels: master && chk("msl-edu-mtf-htf", true),
    ltfStructure: master && chk("msl-edu-mtf-ltf", true),
    structureLabels: master && chk("msl-edu-mtf-labels", false),
    bosChoch: master && chk("msl-edu-mtf-bos-choch", false),
    protectedLevels: master && chk("msl-edu-mtf-protected", false),
    majorLevels: master && chk("msl-edu-mtf-major", true),
    location: master && chk("msl-edu-mtf-location", true),
    scenario: master && chk("msl-edu-mtf-scenario", true),
    transition: master && chk("msl-edu-mtf-transition", true),
    review: master && chk("msl-edu-mtf-review", true),
    planning: master && chk("msl-edu-mtf-planning", false),
    fibonacci: master && chk("msl-edu-mtf-fib", false),
    elliott: master && chk("msl-edu-mtf-elliott", false),
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function mergeElliottFibVisibilityForMtf(
  base: UiEducationalElliottFibonacciVisibility,
  mtf: UiEducationalMtfVisualizationVisibility
): UiEducationalElliottFibonacciVisibility {
  if (!mtf.masterEnabled) {
    return base;
  }
  return {
    ...base,
    enabled: base.enabled || mtf.fibonacci || mtf.elliott,
    fibLevels: base.fibLevels || mtf.fibonacci,
    elliott: base.elliott || mtf.elliott,
    elliottLabels: base.elliottLabels || mtf.elliott,
    anchor: base.anchor || mtf.fibonacci,
    notes: base.notes,
  };
}

export function resolveOverlayEnabledForMtf(
  legacy: UiEducationalStructureOverlayVisibility,
  mtf: UiEducationalMtfVisualizationVisibility
): UiEducationalStructureOverlayVisibility {
  const overlayEnabled = legacy.overlayEnabled || mtf.masterEnabled;
  const majorStructureLevels =
    legacy.majorStructureLevels || (mtf.masterEnabled && mtf.majorLevels);
  return { overlayEnabled, majorStructureLevels };
}

export function filterOverlayLevelsForEducationalMtf(
  overlay: MarketStructureEducationalStructuralLevelOverlay,
  mtf: UiEducationalMtfVisualizationVisibility,
  legacy: UiEducationalStructureOverlayVisibility,
  options?: { narrowLabels?: boolean }
): ReturnType<typeof filterLevelsInternal> {
  const resolved = resolveOverlayEnabledForMtf(legacy, mtf);
  if (!resolved.overlayEnabled) {
    return [];
  }
  const narrow = options?.narrowLabels === true;
  return filterLevelsInternal(overlay, mtf, resolved, narrow);
}

function filterLevelsInternal(
  overlay: MarketStructureEducationalStructuralLevelOverlay,
  mtf: UiEducationalMtfVisualizationVisibility,
  legacy: UiEducationalStructureOverlayVisibility,
  narrow: boolean
) {
  return overlay.levels
    .filter((level) => {
      if (level.price == null || !Number.isFinite(level.price)) {
        return false;
      }
      const isHtf = level.timeframeId === "4H" || HTF_KINDS.has(level.kind);
      const isLtf = level.timeframeId === "1H" || LTF_KINDS.has(level.kind);
      if (HTF_KINDS.has(level.kind) && !mtf.htfLevels && mtf.masterEnabled) {
        return false;
      }
      if (PROTECTED_KINDS.has(level.kind)) {
        if (mtf.masterEnabled && !mtf.protectedLevels) {
          return false;
        }
      }
      if (level.kind === "BOS_UP" || level.kind === "BOS_DOWN" || level.kind === "CHOCH") {
        if (mtf.masterEnabled && !mtf.bosChoch) {
          return false;
        }
      }
      if ((level.kind === "SH" || level.kind === "SL") && mtf.masterEnabled) {
        if (!mtf.ltfStructure && !legacy.majorStructureLevels) {
          return false;
        }
      }
      if (
        (level.kind === "MAJOR_SUPPORT" || level.kind === "MAJOR_RESISTANCE") &&
        mtf.masterEnabled &&
        !mtf.majorLevels
      ) {
        return false;
      }
      if (isHtf && mtf.masterEnabled && !mtf.htfLevels) {
        return false;
      }
      if (isLtf && mtf.masterEnabled && !mtf.ltfStructure && !legacy.majorStructureLevels) {
        if (level.kind === "SH" || level.kind === "SL") {
          return false;
        }
      }
      if (!mtf.masterEnabled && !legacy.overlayEnabled) {
        return false;
      }
      if (
        !mtf.masterEnabled &&
        (level.kind === "SH" || level.kind === "SL") &&
        !legacy.majorStructureLevels
      ) {
        return false;
      }
      return true;
    })
    .map((level) => ({
      ...level,
      shortLabel: level.ambiguous
        ? `${shortenOverlayLabel(level.shortLabel, narrow)} · AMB`
        : shortenOverlayLabel(level.shortLabel, narrow),
    }));
}

export function buildEducationalMtfVisualizationModel(input: {
  viewModel: MarketStructureUiViewModel;
  overlay: MarketStructureEducationalStructuralLevelOverlay | null;
  annotation: MarketStructureEducationalStructuralChartAnnotation | null;
  visibility: UiEducationalMtfVisualizationVisibility;
  legacyOverlayVisibility: UiEducationalStructureOverlayVisibility;
}): EducationalMtfVisualizationModel | null {
  const { viewModel, overlay, annotation, visibility, legacyOverlayVisibility } = input;
  if (!visibility.masterEnabled && !legacyOverlayVisibility.overlayEnabled) {
    return null;
  }
  const enabledLayerIds: string[] = [];
  if (visibility.masterEnabled) {
    enabledLayerIds.push("EDUCATIONAL_MTF_MASTER");
  }
  const chartLevels = overlay
    ? augmentSwingLevelsForChartDisplay(
        filterOverlayLevelsForEducationalMtf(overlay, visibility, legacyOverlayVisibility, {
          narrowLabels: true,
        }),
        annotation,
        legacyOverlayVisibility,
        overlay.timeframe.chartTimeframe,
        { narrowLabels: true, overlay }
      )
    : [];

  const structureLabelKinds = new Set([
    "SH",
    "SL",
    "BSL",
    "SSL",
  ] as const);
  const structureLabelMarkers =
    overlay && visibility.structureLabels && visibility.masterEnabled
      ? overlay.levels
          .filter((l) => structureLabelKinds.has(l.kind as "SH" | "SL" | "BSL" | "SSL"))
          .filter((l) => l.price != null && Number.isFinite(l.price))
          .map((l) => ({
            barIndex: l.barIndex ?? 0,
            timeMs: 0,
            price: l.price ?? 0,
            label: shortenOverlayLabel(l.shortLabel, true),
            timeframeId: l.timeframeId,
          }))
      : [];

  const badges: EducationalMtfVisualizationModel["chartBadges"] = [];
  if (overlay && (visibility.masterEnabled || legacyOverlayVisibility.overlayEnabled)) {
    badges.push({
      id: "htf-trend",
      text: formatHtfTrendBadgeText(overlay),
      anchor: "top-right",
      lineIndex: 0,
    });
    badges.push({
      id: "ltf-trend",
      text: formatLtfTrendBadgeText(overlay),
      anchor: "top-right",
      lineIndex: 1,
    });
    badges.push({
      id: "htf-data-source",
      text: "HTF 4H · DERIVED FROM 1H",
      anchor: "top-right",
      lineIndex: 2,
    });
  }
  if (visibility.location && viewModel.marketLocation?.ltf) {
    badges.push({
      id: "location",
      text: formatLocationBadgeText(viewModel.marketLocation.ltf.classification),
      anchor: "top-left",
      lineIndex: 0,
    });
    enabledLayerIds.push("LOCATION");
  }
  if (visibility.scenario && viewModel.scenarioInterpretation?.primary) {
    const p = viewModel.scenarioInterpretation.primary;
    badges.push({
      id: "scenario-primary",
      text: `PRIMARY · ${p.scenarioTypeLabel}`,
      anchor: "top-left",
      lineIndex: 1,
    });
    enabledLayerIds.push("SCENARIO");
  }
  if (visibility.scenario && viewModel.scenarioInterpretation?.alternative) {
    const a = viewModel.scenarioInterpretation.alternative;
    badges.push({
      id: "scenario-alternative",
      text: `ALT · ${a.scenarioTypeLabel}`,
      anchor: "top-left",
      lineIndex: 2,
    });
  }
  if (visibility.transition && viewModel.contextTransition) {
    badges.push({
      id: "transition",
      text: `TRANSITION · ${viewModel.contextTransition.transitionCategory.replace(/_/g, " ")}`,
      anchor: "top-left",
      lineIndex: 3,
    });
    enabledLayerIds.push("TRANSITION");
  }
  if (visibility.review && viewModel.structuralReviewContext?.reviewRequired) {
    badges.push({
      id: "review",
      text: "STRUCTURAL REVIEW",
      anchor: "bottom-left",
      lineIndex: 0,
    });
    enabledLayerIds.push("REVIEW");
  }

  const panelSections: EducationalMtfVisualizationModel["panelSections"] = [];
  panelSections.push({
    title: "HTF DATA",
    lines: [
      "Production HTF track: DERIVED_1H_4H (500×1H → 4H aggregation).",
      "Native 4H is not shown on this chart (MSL-32 research only).",
    ],
  });
  if (overlay) {
    panelSections.push({
      title: "CURRENT STRUCTURE (OVERLAY)",
      lines: overlay.levels.slice(0, 12).map((l) => `${l.shortLabel}: ${l.fullLabel}`),
    });
  }
  if (viewModel.marketLocation) {
    panelSections.push({
      title: "LOCATION",
      lines: [
        viewModel.marketLocation.locationComparison,
        viewModel.marketLocation.locationComparisonNote,
        viewModel.marketLocation.descriptiveNote,
      ].filter(Boolean),
    });
  }
  if (viewModel.scenarioInterpretation) {
    const lines: string[] = [viewModel.scenarioInterpretation.globalDisclaimer];
    if (viewModel.scenarioInterpretation.primary) {
      lines.push(`Primary: ${viewModel.scenarioInterpretation.primary.scenarioTypeLabel}`);
    }
    if (viewModel.scenarioInterpretation.alternative) {
      lines.push(`Alternative: ${viewModel.scenarioInterpretation.alternative.scenarioTypeLabel}`);
    }
    panelSections.push({ title: "SCENARIO", lines });
  }
  if (viewModel.contextTransition) {
    panelSections.push({
      title: "TRANSITION",
      lines: [
        viewModel.contextTransition.state,
        ...viewModel.contextTransition.whatChanged,
        ...viewModel.contextTransition.whyChanged,
      ],
    });
  }
  if (viewModel.structuralReviewContext) {
    panelSections.push({
      title: "REVIEW",
      lines: [
        viewModel.structuralReviewContext.reviewRequired
          ? "Review required (not a trade signal)."
          : "No structural review flag.",
        ...viewModel.structuralReviewContext.whyReview,
      ],
    });
  }
  if (visibility.planning && viewModel.tradePlanningContext) {
    panelSections.push({
      title: "PLANNING (EDUCATIONAL REFERENCES)",
      lines: [
        viewModel.tradePlanningContext.structuralCondition,
        ...viewModel.tradePlanningContext.structuralReferences,
        viewModel.tradePlanningContext.importantNote,
      ],
    });
  }

  const whatWouldChangeLines: string[] = [];
  if (annotation) {
    for (const item of annotation.educationalAnnotations) {
      if (item.whatWouldChange) {
        whatWouldChangeLines.push(item.whatWouldChange);
      }
    }
  }
  if (viewModel.scenarioInterpretation?.primary?.structuralInvalidationNote) {
    whatWouldChangeLines.push(viewModel.scenarioInterpretation.primary.structuralInvalidationNote);
  }

  if (visibility.htfLevels) {
    enabledLayerIds.push("HTF_LEVELS");
  }
  if (visibility.ltfStructure) {
    enabledLayerIds.push("LTF_STRUCTURE");
  }
  if (visibility.fibonacci) {
    enabledLayerIds.push("FIBONACCI");
  }
  if (visibility.elliott) {
    enabledLayerIds.push("ELLIOTT");
  }

  return {
    schemaVersion: "1.0",
    htfDataSourceLine: "HTF DATA: DERIVED 1H → 4H",
    chartBadges: badges,
    structureLabelMarkers,
    chartLevels,
    panelSections,
    whatWouldChangeLines,
    enabledLayerIds,
    semanticGuards: EDUCATIONAL_MTF_SEMANTIC_GUARDS,
  };
}

export function renderEducationalMtfPanelHtml(model: EducationalMtfVisualizationModel | null): string {
  if (!model) {
    return "";
  }
  const parts: string[] = [
    `<div class="edu-struct-panel edu-mtf-panel" data-msl="edu-mtf-viz">`,
    `<div class="edu-struct-title">Educational Structure Explanation</div>`,
    `<div class="edu-ann-line">${escapeHtml(model.htfDataSourceLine)}</div>`,
  ];
  for (const sec of model.panelSections) {
    parts.push(`<div class="edu-struct-title">${escapeHtml(sec.title)}</div>`);
    for (const line of sec.lines) {
      parts.push(`<div class="edu-ann-line">${escapeHtml(line)}</div>`);
    }
  }
  if (model.whatWouldChangeLines.length) {
    parts.push(`<div class="edu-struct-title">WHAT WOULD CHANGE?</div>`);
    parts.push(`<ul class="edu-what-if">`);
    for (const line of model.whatWouldChangeLines.slice(0, 8)) {
      parts.push(`<li>${escapeHtml(line)}</li>`);
    }
    parts.push(`</ul>`);
  }
  parts.push(`</div>`);
  return parts.join("");
}

export function projectEducationalMtfResearchSnapshot(
  model: EducationalMtfVisualizationModel,
  meta: {
    symbol: string;
    evaluationBarIndex: number;
    evaluationPrice: number | null;
    datasetChecksum: string;
  }
): Record<string, unknown> {
  return {
    schemaVersion: "msl-33-snapshot-v1",
    symbol: meta.symbol,
    evaluationBarIndex: meta.evaluationBarIndex,
    evaluationPrice: meta.evaluationPrice,
    datasetChecksum: meta.datasetChecksum,
    htfDataSource: model.htfDataSourceLine,
    enabledLayers: [...model.enabledLayerIds],
    chartLevels: model.chartLevels.map((l) => ({
      id: l.id,
      kind: l.kind,
      price: l.price,
      shortLabel: l.shortLabel,
      timeframeId: l.timeframeId,
      source: l.source,
      status: l.status,
      ambiguous: l.ambiguous,
      tooltipLines: [...l.tooltipLines],
    })),
    chartBadges: model.chartBadges.map((b) => ({ id: b.id, text: b.text })),
    structureLabelMarkers: model.structureLabelMarkers.map((m) => ({
      barIndex: m.barIndex,
      label: m.label,
      price: m.price,
      timeframeId: m.timeframeId,
    })),
    semanticGuards: model.semanticGuards,
  };
}

export { colorRoleToCss };
