import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  OR_BULLISH_RECLAIM_PHASE14_SCHEMA,
  buildPhase14BullishReclaimAuditReport,
  classifyDecisionSupport,
} from "../opportunity-radar-bullish-reclaim-phase14-audit";
import { OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG } from "../opportunity-radar-bullish-reclaim-descriptive-panel";
import {
  detectBullishReclaimCandidates,
  filterCloseReclaimOnly,
} from "../opportunity-radar-bullish-reclaim-research";

function c(i: number, open: number, high: number, low: number, close: number): Candle {
  return { time: 1_700_000_000_000 + i * 14_400_000, open, high, low, close, volume: 1 };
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

describe("phase-14 bullish reclaim decision-support audit", () => {
  it("current-bar evaluation on synthetic BTC", () => {
    const report = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(200) } as never);
    const btc = report.currentBarObservation.find((r) => r.symbol === "BTCUSDT")!;
    assert.equal(btc.currentReclaim, true);
    assert.ok(btc.reclaimBullishIndex);
  });

  it("no lookahead in audit path", () => {
    const report = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(200) } as never);
    assert.equal(report.noLookahead.passed, true);
  });

  it("feature flag audit documents default off", () => {
    const report = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(120) } as never);
    assert.equal(report.currentState.defaultEnabled, false);
    assert.equal(report.currentState.featureFlag, OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG);
    assert.equal(report.featureFlagAudit.defaultUnchanged, true);
  });

  it("ui isolation flags for core subsystems", () => {
    const report = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(120) } as never);
    assert.equal(report.uiIsolation.msl!.isolated, true);
    assert.equal(report.uiIsolation.alerts!.isolated, true);
    assert.equal(report.uiIsolation.longContext!.isolated, true);
    assert.equal(report.uiIsolation.indexedDb!.isolated, true);
  });

  it("LONG REVIEW classifier untouched", () => {
    const report = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(120) } as never);
    assert.equal(report.longReviewRelationship.touchesLongContextClassifier, false);
  });

  it("representative event classification", () => {
    const closes = filterCloseReclaimOnly(
      detectBullishReclaimCandidates({ symbol: "BTCUSDT", candles: synthSeries(200) })
    );
    assert.ok(closes.length);
    const u = classifyDecisionSupport(closes[closes.length - 1]!);
    assert.ok(u.usabilityClass);
  });

  it("forbidden language audit runs and reports findings", () => {
    const report = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(200) } as never);
    assert.ok(Array.isArray(report.forbiddenLanguageAudit.violations));
    if (!report.forbiddenLanguageAudit.passed) {
      assert.ok(report.forbiddenLanguageAudit.violations.length > 0);
    }
  });

  it("chart marker audit documented", () => {
    const report = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(120) } as never);
    assert.equal(report.chartMarkerAudit.competesWithBosChoch, false);
  });

  it("deterministic schema and production gate", () => {
    const a = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(150) } as never);
    const b = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(150) } as never);
    assert.equal(a.researchVersion, OR_BULLISH_RECLAIM_PHASE14_SCHEMA);
    assert.equal(a.productionImplementationAllowed, false);
    assert.equal(a.usability.high, b.usability.high);
  });

  it("production safety block", () => {
    const report = buildPhase14BullishReclaimAuditReport({ BTCUSDT: synthSeries(120) } as never);
    assert.equal(report.productionSafety.mslChanged, "NO");
    assert.equal(report.productionSafety.productionCodeChanged, "NO");
  });

  it(
    "integration JSON when present",
    { skip: !existsSync("out/or-bullish-reclaim-phase14-audit.json") },
    () => {
      const raw = JSON.parse(readFileSync("out/or-bullish-reclaim-phase14-audit.json", "utf8"));
      assert.equal(raw.researchVersion, OR_BULLISH_RECLAIM_PHASE14_SCHEMA);
      assert.equal(raw.productionImplementationAllowed, false);
    }
  );
});
