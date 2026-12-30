import type { OpportunityRadarTimeframeId } from "../opportunity-radar/opportunity-radar-types";

export type OrChartFocusState = OpportunityRadarTimeframeId | null;

export function toggleChartFocus(
  current: OrChartFocusState,
  requested: OpportunityRadarTimeframeId
): OrChartFocusState {
  return current === requested ? null : requested;
}

export function isChartPanelHiddenInFocus(
  timeframeId: OpportunityRadarTimeframeId,
  focus: OrChartFocusState
): boolean {
  return focus != null && focus !== timeframeId;
}

export function focusGridClassNames(focus: OrChartFocusState): string[] {
  const classes = ["or-charts-grid"];
  if (focus != null) {
    classes.push("or-charts-focus");
    classes.push(`or-charts-focus-${focus.toLowerCase()}`);
  }
  return classes;
}

export function chartPanelClassNames(
  timeframeId: OpportunityRadarTimeframeId,
  focus: OrChartFocusState
): string[] {
  const classes = ["or-chart-panel"];
  if (focus === timeframeId) {
    classes.push("or-chart-panel--focus");
  }
  if (isChartPanelHiddenInFocus(timeframeId, focus)) {
    classes.push("or-chart-panel--hidden");
  }
  return classes;
}

export function maximizeAriaLabel(timeframeId: OpportunityRadarTimeframeId): string {
  return `${timeframeId} grafiğini büyüt`;
}

export function restoreAriaLabel(timeframeId: OpportunityRadarTimeframeId): string {
  return `${timeframeId} grafiğini küçült`;
}

/** Maximized timeframe persists when the user selects another symbol (detail re-render re-applies layout). */
export function focusTimeframeSurvivesSymbolChange(focus: OrChartFocusState): OrChartFocusState {
  return focus;
}
