import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { computeHistoricalFrozenOhlcvDatasetChecksum } from "../../wave/historical-frozen-ohlcv-dataset-hash";
import { BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM } from "../../wave/historical-frozen-ohlcv-dataset-types";
import { loadBtcusdt1hResearchFrozenDatasetV1 } from "../../wave/historical-frozen-ohlcv-dataset";
import {
  resolveLegacyCheckboxPresetFromMasterModes,
  UI_MASTER_TOGGLE_IDS,
} from "../market-structure-ui-educational-mode-consolidation";
import { UI_MASTER_MODE_STRUCTURE_LEGACY_IDS } from "../market-structure-ui-educational-mode-consolidation-types";

const ROOT = join(process.cwd(), "src/browser");

describe("market-structure-ui-educational-mode-consolidation (MSL-39)", () => {
  it("1 — structure master enables HTF→LTF→SH/SL→protected→BOS→location stack", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: true,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.equal(preset["msl-vis-htf"], true);
    assert.equal(preset["msl-edu-mtf-htf"], true);
    assert.equal(preset["msl-edu-mtf-ltf"], true);
    assert.equal(preset["msl-vis-structure"], true);
    assert.equal(preset["msl-edu-mtf-labels"], true);
    assert.equal(preset["msl-edu-mtf-protected"], true);
    assert.equal(preset["msl-vis-break"], true);
    assert.equal(preset["msl-edu-mtf-bos-choch"], true);
    assert.equal(preset["msl-edu-mtf-location"], true);
    assert.equal(preset["msl-edu-mtf-scenario"], false);
    assert.equal(preset["msl-edu-mtf-fib"], false);
  });

  it("2 — all masters off clears structure legacy ids", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: false,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    for (const id of UI_MASTER_MODE_STRUCTURE_LEGACY_IDS) {
      assert.equal(preset[id], false, id);
    }
    assert.equal(preset["msl-edu-reading-mode"], false);
  });

  it("3 — reading master drives reading workflow toggle and annotation subset", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: false,
      educationalReading: true,
      elliottFibonacci: false,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-reading-mode"], true);
    assert.equal(preset["msl-edu-ann-structure"], true);
    assert.equal(preset["msl-edu-ann-timeline"], true);
  });

  it("4 — Elliott/Fibonacci master enables EFI legacy group", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: false,
      educationalReading: false,
      elliottFibonacci: true,
      advancedResearch: false,
    });
    assert.equal(preset["msl-edu-elliott-fib"], true);
    assert.equal(preset["msl-edu-ef-fib"], true);
    assert.equal(preset["msl-edu-ef-notes"], true);
  });

  it("5 — advanced master only enables education mode (legacy panel exposed in UI)", () => {
    const preset = resolveLegacyCheckboxPresetFromMasterModes({
      structure: false,
      educationalReading: false,
      elliottFibonacci: false,
      advancedResearch: true,
    });
    assert.equal(preset["msl-education-mode"], true);
    assert.equal(preset["msl-edu-mtf-scenario"], undefined);
  });

  it("6 — frozen BTC checksum unchanged", () => {
    const loaded = loadBtcusdt1hResearchFrozenDatasetV1();
    const checksum = computeHistoricalFrozenOhlcvDatasetChecksum(loaded.candles);
    assert.equal(checksum, BTCUSDT_1H_RESEARCH_FROZEN_EXPECTED_DATASET_CHECKSUM);
  });

  it("7 — module is DOM mapping only; no MSL builders", () => {
    const mod = readFileSync(
      join(ROOT, "market-structure-ui-educational-mode-consolidation.ts"),
      "utf8"
    );
    assert.ok(mod.includes("resolveLegacyCheckboxPresetFromMasterModes"));
    assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurface"));
    assert.ok(!mod.includes("detectSwings"));
    assert.ok(!mod.includes("fetch("));
  });

  it("8 — HTML and app wire four master toggles", () => {
    const html = readFileSync(join(process.cwd(), "market-structure-ui.html"), "utf8");
    const app = readFileSync(join(ROOT, "market-structure-ui-app.ts"), "utf8");
    for (const id of Object.values(UI_MASTER_TOGGLE_IDS)) {
      assert.ok(html.includes(id), id);
    }
    assert.ok(html.includes("msl-ui-advanced-research"));
    assert.ok(app.includes("bindEducationalUiMasterModes"));
  });
});
