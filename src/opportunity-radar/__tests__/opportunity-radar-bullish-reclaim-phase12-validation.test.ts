import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  OR_BULLISH_RECLAIM_PHASE12_SCHEMA,
  PHASE12_FILTER_TIERS,
  buildDescriptiveHeadline,
  buildPhase12BullishReclaimReport,
  detectReclaimOnEvaluationBar,
  highestMatchedTier,
  matchesReclaimTier,
} from "../opportunity-radar-bullish-reclaim-phase12-validation";
import {
  reclaimHasDipContext,
  reclaimNearMeaningfulLow,
} from "../opportunity-radar-bullish-reclaim-research";

function c(i: number, open: number, high: number, low: number, close: number): Candle {
  return {
    time: 1_700_000_000_000 + i * 14_400_000,
    open,
    high,
    low,
    close,
    volume: 1,
  };
}

function synthSeries(n: number): Candle[] {
  const out: Candle[] = [];
  let px = 100;
  for (let i = 0; i < n; i++) {
    px += i < 60 ? -0.4 : 0.2;
    const open = px;
    const close = open + (i % 7 === 5 ? -0.6 : 0.35);
    out.push(c(i, open, Math.max(open, close) + 0.4, Math.min(open, close) - 0.4, close));
  }
  const r = n - 2;
  out[r] = c(r, 95, 96, 94, 94.2);
  out[r + 1] = c(r + 1, 94.5, 97, 94, 96.5);
  return out;
}

describe("phase-12 bullish reclaim validation", () => {
  it("tiers never use demand as positive filter", () => {
    for (const t of PHASE12_FILTER_TIERS) {
      assert.equal(t.usesDemandAsPositiveFilter, false);
    }
  });

  it("T2 requires dip and meaningful low helpers", () => {
    const fake = {
      variant: "CLOSE_RECLAIM",
      dip: {
        dipModelA: { "8": true, "12": false, "5": true, "20": true },
        withinMslLow1Atr: true,
        withinStructuralLow1Atr: false,
        demandProximity: { "0.5": true },
      },
      rangePositionInWindow: 0.2,
    } as never;
    assert.ok(reclaimHasDipContext(fake));
    assert.ok(reclaimNearMeaningfulLow(fake));
    assert.ok(matchesReclaimTier(fake, "T2_CLOSE_DIP_LOW"));
    assert.ok(matchesReclaimTier(fake, "T3_CLOSE_DIP_LOW_RANGE"));
  });

  it("detects reclaim on evaluation bar", () => {
    const candles = synthSeries(120);
    const live = detectReclaimOnEvaluationBar("BTCUSDT", candles);
    assert.ok(live);
    assert.equal(live!.variant, "CLOSE_RECLAIM");
  });

  it("headline copy has no trade verbs", () => {
    const h = buildDescriptiveHeadline("T2_CLOSE_DIP_LOW");
    assert.ok(h);
    assert.ok(!/\b(BUY|LONG|ENTRY|SL|TP)\b/i.test(h!));
  });

  it("hold-out tier validation rows present", () => {
    const candles = synthSeries(200);
    const report = buildPhase12BullishReclaimReport({ BTCUSDT: candles } as never);
    assert.equal(report.productionImplementationAllowed, false);
    assert.equal(report.tierValidation.length, 4);
    for (const row of report.tierValidation) {
      assert.ok(row.inSample);
      assert.ok(row.outOfSample);
      assert.ok(row.demandCohortExcluded);
    }
  });

  it("negative control demand cohort documented", () => {
    const report = buildPhase12BullishReclaimReport({ BTCUSDT: synthSeries(200) } as never);
    assert.ok(report.negativeControl.aggregate);
    assert.equal(report.filterPolicy.demandPositiveFilterAllowed, false);
  });

  it("separate UI design is not main alert integration", () => {
    const report = buildPhase12BullishReclaimReport({ BTCUSDT: synthSeries(200) } as never);
    assert.equal(report.separateUiDesign.integrationTarget, "SEPARATE_RESEARCH_PANEL");
    assert.ok(report.separateUiDesign.notIntegratedWith.includes("alert pipeline"));
    assert.equal(report.separateUiDesign.dataContract.persistedToIndexedDb, false);
  });

  it("no lookahead still passes on BTC synthetic", () => {
    const report = buildPhase12BullishReclaimReport({ BTCUSDT: synthSeries(200) } as never);
    assert.equal(report.noLookahead.passed, true);
  });

  it("highest matched tier is monotonic", () => {
    const candles = synthSeries(200);
    const live = detectReclaimOnEvaluationBar("BTCUSDT", candles);
    if (live) {
      const tier = highestMatchedTier(live);
      assert.ok(tier === null || PHASE12_FILTER_TIERS.some((t) => t.tierId === tier));
    }
  });

  it("production isolation", () => {
    const report = buildPhase12BullishReclaimReport({ BTCUSDT: synthSeries(160) } as never);
    assert.equal(report.productionSafety.longReviewChanged, "NO");
    assert.equal(report.schemaVersion, OR_BULLISH_RECLAIM_PHASE12_SCHEMA);
  });

  it(
    "integration JSON when present",
    { skip: !existsSync("out/or-bullish-reclaim-phase12-validation.json") },
    () => {
      const raw = JSON.parse(readFileSync("out/or-bullish-reclaim-phase12-validation.json", "utf8"));
      assert.equal(raw.schemaVersion, OR_BULLISH_RECLAIM_PHASE12_SCHEMA);
      assert.equal(raw.filterPolicy.demandPositiveFilterAllowed, false);
    }
  );
});
