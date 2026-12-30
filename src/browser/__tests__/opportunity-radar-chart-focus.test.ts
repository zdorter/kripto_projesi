import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chartPanelClassNames,
  focusGridClassNames,
  focusTimeframeSurvivesSymbolChange,
  isChartPanelHiddenInFocus,
  maximizeAriaLabel,
  restoreAriaLabel,
  toggleChartFocus,
} from "../opportunity-radar-chart-focus";
import {
  OPPORTUNITY_CHART_HOST_HEIGHT_FOCUS,
  OPPORTUNITY_CHART_HOST_HEIGHT_NORMAL,
} from "../opportunity-radar-charts";

describe("opportunity-radar chart focus state", () => {
  it("initial focus state is null (no maximized chart)", () => {
    assert.equal(toggleChartFocus(null, "4H"), "4H");
  });

  it("maximize 4H", () => {
    assert.equal(toggleChartFocus(null, "4H"), "4H");
  });

  it("maximize 1H switches focus from 4H", () => {
    assert.equal(toggleChartFocus("4H", "1H"), "1H");
  });

  it("only one chart maximized at a time", () => {
    const focus = toggleChartFocus(null, "15M");
    assert.equal(focus, "15M");
    assert.equal(isChartPanelHiddenInFocus("4H", focus), true);
    assert.equal(isChartPanelHiddenInFocus("15M", focus), false);
  });

  it("restore chart toggles same timeframe off", () => {
    assert.equal(toggleChartFocus("4H", "4H"), null);
  });

  it("hidden panels in focus mode exclude the focused timeframe", () => {
    assert.equal(isChartPanelHiddenInFocus("1H", "4H"), true);
    assert.equal(isChartPanelHiddenInFocus("4H", "4H"), false);
  });

  it("focus grid adds modifier class when maximized", () => {
    assert.deepEqual(focusGridClassNames(null), ["or-charts-grid"]);
    assert.ok(focusGridClassNames("5M").includes("or-charts-focus"));
    assert.ok(focusGridClassNames("5M").includes("or-charts-focus-5m"));
  });

  it("panel classes mark focus and hidden", () => {
    const focused = chartPanelClassNames("4H", "4H");
    assert.ok(focused.includes("or-chart-panel--focus"));
    assert.ok(!focused.includes("or-chart-panel--hidden"));
    const hidden = chartPanelClassNames("1H", "4H");
    assert.ok(hidden.includes("or-chart-panel--hidden"));
  });

  it("accessibility labels for maximize and restore", () => {
    assert.match(maximizeAriaLabel("4H"), /4H/);
    assert.match(restoreAriaLabel("4H"), /4H/);
  });

  it("chart host height constants differ for normal vs focus layout", () => {
    assert.equal(OPPORTUNITY_CHART_HOST_HEIGHT_NORMAL, 220);
    assert.ok(OPPORTUNITY_CHART_HOST_HEIGHT_FOCUS > OPPORTUNITY_CHART_HOST_HEIGHT_NORMAL);
  });

  it("symbol change does not leave stale timeframe — focus state stays explicit", () => {
    assert.equal(focusTimeframeSurvivesSymbolChange("4H"), "4H");
    assert.equal(focusTimeframeSurvivesSymbolChange(null), null);
  });

  it("selected timeframe remains consistent when toggling focus", () => {
    assert.equal(toggleChartFocus(null, "15M"), "15M");
    assert.equal(toggleChartFocus("15M", "15M"), null);
  });
});
