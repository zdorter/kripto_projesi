/**
 * Lightweight Charts adapters — reuse central OR display formatters.
 */
import {
  formatOpportunityDateLocal,
  formatOpportunityDateTimeLocal,
} from "../opportunity-radar/opportunity-radar-display-format";

export {
  formatOpportunityDateLocal as formatOpportunityChartCandleDateLocal,
  formatOpportunityDateTimeLocal as formatOpportunityChartCandleTimeLocal,
} from "../opportunity-radar/opportunity-radar-display-format";

export type OpportunityChartLwcTime = number | { year: number; month: number; day: number };

function opportunityChartTimeMsFromLwc(time: OpportunityChartLwcTime): number {
  if (typeof time === "number") {
    return time * 1000;
  }
  return Date.UTC(time.year, time.month - 1, time.day);
}

/** Crosshair label (LWC localization.timeFormatter). */
export function formatOpportunityChartLwcTime(time: OpportunityChartLwcTime): string {
  return formatOpportunityDateTimeLocal(opportunityChartTimeMsFromLwc(time));
}

/** X-axis tick labels — date only (LWC timeScale.tickMarkFormatter). */
export function formatOpportunityChartLwcTickMark(
  time: OpportunityChartLwcTime,
  _tickMarkType?: string,
  _locale?: string
): string | null {
  return formatOpportunityDateLocal(opportunityChartTimeMsFromLwc(time));
}
