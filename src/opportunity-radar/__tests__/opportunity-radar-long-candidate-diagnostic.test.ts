import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import { OPPORTUNITY_RADAR_SYMBOLS, OPPORTUNITY_RADAR_TIMEFRAMES } from "../opportunity-radar-config";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";
import {
  buildLongCandidateDiagnosticReport,
  buildLongDiagnosticSymbolRow,
  buildPullbackEvidence,
  classifyLongDiagnosticStage,
  format5mRecoveryLine,
  has5mRecoveryEvidence,
  hasCounterMoveEvidence,
  mtfDiagnosticContextLabel,
  pairRowsForSnap,
} from "../opportunity-radar-long-candidate-diagnostic";
import { classifyMtfLongPattern } from "../opportunity-radar-long-review";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";
import type { OpportunityRadarSymbol } from "../opportunity-radar-types";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 7) * 6;
    c[i] = { ...c[i]!, open: 100 + w, high: 104 + w, low: 96 + w, close: 100 + w };
  }
  return c;
}

function uniformCandles(n: number, symbol: OpportunityRadarSymbol) {
  const byTf = {
    "4H": wave(n),
    "1H": wave(n),
    "15M": wave(n),
    "5M": wave(n),
  };
  return { symbol, byTf };
}

describe("opportunity-radar long candidate diagnostic", () => {
  it("1–2: nine symbols and four timeframes in report", () => {
    const packs = OPPORTUNITY_RADAR_SYMBOLS.map((s) => uniformCandles(120, s));
    const symbolCandles = Object.fromEntries(packs.map((p) => [p.symbol, p.byTf]));
    const report = buildLongCandidateDiagnosticReport({
      evaluationTime: "2026-01-01T00:00:00.000Z",
      symbols: OPPORTUNITY_RADAR_SYMBOLS,
      symbolCandles,
    });
    assert.equal(report.rows.length, 9);
    assert.equal(report.symbolsFetchedOk, 9);
    for (const row of report.rows) {
      assert.equal(row.tfSummaries.length, 4);
      for (const tf of OPPORTUNITY_RADAR_TIMEFRAMES) {
        assert.ok(row.trends[tf]);
      }
    }
  });

  it("3: diagnostic stage classification", () => {
    const snap = buildStructuralSnapshotFromCandles(uniformCandles(120, "BTCUSDT").byTf);
    const stage = classifyLongDiagnosticStage(snap);
    assert.ok(
      [
        "NO_LONG_CONTEXT",
        "HTF_NOT_CONFIRMED",
        "LONG_CONTEXT",
        "PULLBACK_DEVELOPING",
        "PULLBACK_MATURE_RECOVERY",
        "MANUAL_REVIEW_CANDIDATE",
      ].includes(stage)
    );
  });

  it("4–6: MTF context labels", () => {
    const aligned = mtfDiagnosticContextLabel(
      classifyMtfLongPattern("BULLISH", "BULLISH", "BULLISH", "BULLISH").pattern,
      "BULLISH",
      "BULLISH",
      "BULLISH",
      "BULLISH"
    );
    assert.equal(aligned, "ALIGNED");

    const pull = mtfDiagnosticContextLabel(
      classifyMtfLongPattern("BULLISH", "BULLISH", "BEARISH", "BEARISH").pattern,
      "BULLISH",
      "BULLISH",
      "BEARISH",
      "BEARISH"
    );
    assert.equal(pull, "HTF ALIGNED / LTF PULLBACK");

    const conflict = mtfDiagnosticContextLabel(
      classifyMtfLongPattern("BEARISH", "BULLISH", "BULLISH", "BULLISH").pattern,
      "BEARISH",
      "BULLISH",
      "BULLISH",
      "BULLISH"
    );
    assert.equal(conflict, "HTF CONFLICT");

    const notConf = mtfDiagnosticContextLabel(
      classifyMtfLongPattern("NEUTRAL", "BULLISH", "BULLISH", "BULLISH").pattern,
      "NEUTRAL",
      "BULLISH",
      "BULLISH",
      "BULLISH"
    );
    assert.equal(notConf, "HTF NOT CONFIRMED");
  });

  it("7–8: pullback and recovery evidence", () => {
    const snap = buildStructuralSnapshotFromCandles(uniformCandles(120, "ETHUSDT").byTf);
    const ev = buildPullbackEvidence(snap);
    assert.ok(["YES", "NO", "N/A"].includes(ev.m15CounterMove));
    assert.ok(["YES", "NO", "N/A"].includes(ev.m5ChochUp));
    const m5 = snap.timeframes["5M"];
    const recovery = format5mRecoveryLine(m5);
    assert.ok(recovery.length > 0);
    assert.equal(typeof has5mRecoveryEvidence(m5), "boolean");
    assert.equal(typeof hasCounterMoveEvidence(m5), "boolean");
  });

  it("9–10: pair metrics and active leg preserved on row", () => {
    const { byTf } = uniformCandles(120, "SOLUSDT");
    const snap = buildStructuralSnapshotFromCandles(byTf);
    const row = buildLongDiagnosticSymbolRow("SOLUSDT", snap, true, null);
    const h1 = row.tfSummaries.find((t) => t.timeframeId === "1H")!;
    const tfSnap = snap.timeframes["1H"];
    if (tfSnap.latestHighPairMetrics) {
      assert.equal(h1.highPair.atrNormalized, tfSnap.latestHighPairMetrics.atrNormalized);
      assert.equal(h1.highPair.band, tfSnap.latestHighPairMetrics.significanceBand);
    }
    if (tfSnap.activeLegMetrics) {
      assert.equal(h1.activeLeg.atrNormalized, tfSnap.activeLegMetrics.atrNormalized);
      assert.equal(h1.activeLeg.band, tfSnap.activeLegMetrics.significanceBand);
    }
    const pairs = pairRowsForSnap("SOLUSDT", tfSnap);
    assert.ok(pairs.length <= 2);
  });

  it("11: invalidation reference preserved", () => {
    const snap = buildStructuralSnapshotFromCandles(uniformCandles(120, "LINKUSDT").byTf);
    const row = buildLongDiagnosticSymbolRow("LINKUSDT", snap, true, null);
    assert.ok(row.invalidationReference.length > 0);
  });

  it("12: representative example selection", () => {
    const symbolCandles = Object.fromEntries(
      OPPORTUNITY_RADAR_SYMBOLS.map((s) => [s, uniformCandles(120, s).byTf])
    );
    const report = buildLongCandidateDiagnosticReport({
      evaluationTime: "2026-01-01T00:00:00.000Z",
      symbols: OPPORTUNITY_RADAR_SYMBOLS,
      symbolCandles,
    });
    assert.equal(report.representatives.length, 4);
    for (const rep of report.representatives) {
      assert.ok(rep.category);
      assert.ok(rep.selectionReason.length > 0);
    }
  });

  it("13: opportunity output unchanged after diagnostic report build", () => {
    const symbol: OpportunityRadarSymbol = "BTCUSDT";
    const byTf = uniformCandles(120, symbol).byTf;
    const opts = { nowUtc: "2026-01-01T12:00:00.000Z" as const };
    const before = evaluateOpportunityCandidatesFromCandles(symbol, byTf, opts);
    buildLongCandidateDiagnosticReport({
      evaluationTime: "2026-01-01T00:00:00.000Z",
      symbols: [symbol],
      symbolCandles: { [symbol]: byTf },
    });
    buildLongDiagnosticSymbolRow(
      symbol,
      buildStructuralSnapshotFromCandles(byTf),
      true,
      null
    );
    const after = evaluateOpportunityCandidatesFromCandles(symbol, byTf, opts);
    assert.deepEqual(before, after);
  });
});
