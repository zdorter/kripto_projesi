import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flatCandles } from "../../wave/__tests__/test-helpers";
import { buildStructuralSnapshotFromCandles } from "../opportunity-radar-structure";
import {
  resolveLongReviewStructuralSnapshot,
  has4hLongContext,
} from "../opportunity-radar-long-review-snapshot";
import { renderLongManualReviewHtml } from "../../browser/opportunity-radar-long-review-panel";
import { evaluateOpportunityCandidatesFromCandles } from "../opportunity-radar-evaluator";

function wave(n: number) {
  const c = flatCandles(n, 100);
  for (let i = 0; i < c.length; i++) {
    const w = Math.sin(i / 6) * 10;
    c[i] = { ...c[i]!, high: 115 + w, low: 85 + w, open: 100 + w, close: 100 + w };
  }
  return c;
}

describe("opportunity-radar long review snapshot resolution", () => {
  it("Case A: current with symbol yields longContext in LONG REVIEW HTML", () => {
    const c = wave(100);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const current = buildStructuralSnapshotFromCandles(byTf, "BTCUSDT");
    assert.ok(has4hLongContext(current));
    const resolved = resolveLongReviewStructuralSnapshot({
      symbol: "BTCUSDT",
      current,
      row: null,
      alert: null,
    });
    const html = renderLongManualReviewHtml(resolved.snapshot, {
      longContextUnavailable: resolved.longContextUnavailable,
    });
    assert.match(html, /LONG context:/);
    assert.doesNotMatch(html, /LONG context: unavailable/);
  });

  it("Case B: prefers current over alert without longContext", () => {
    const c = wave(100);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const current = buildStructuralSnapshotFromCandles(byTf, "BTCUSDT");
    const alert = buildStructuralSnapshotFromCandles(byTf);
    assert.equal(alert.timeframes["4H"].longContext ?? null, null);
    const resolved = resolveLongReviewStructuralSnapshot({
      symbol: "BTCUSDT",
      current,
      row: null,
      alert,
    });
    assert.equal(resolved.source, "CURRENT");
    assert.equal(resolved.longContextUnavailable, false);
  });

  it("Case C: alert fallback marks unavailable when no longContext", () => {
    const c = wave(100);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const alert = buildStructuralSnapshotFromCandles(byTf);
    const resolved = resolveLongReviewStructuralSnapshot({
      symbol: "BTCUSDT",
      current: null,
      row: null,
      alert,
      candlesByTf: null,
    });
    assert.equal(resolved.source, "ALERT_FALLBACK");
    assert.equal(resolved.longContextUnavailable, true);
    const html = renderLongManualReviewHtml(resolved.snapshot, {
      longContextUnavailable: resolved.longContextUnavailable,
    });
    assert.match(html, /LONG context:.*unavailable/);
  });

  it("Case D: evaluator regression", () => {
    const c = wave(80);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const before = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    resolveLongReviewStructuralSnapshot({
      symbol: "BTCUSDT",
      current: buildStructuralSnapshotFromCandles(byTf, "BTCUSDT"),
      row: null,
      alert: null,
    });
    const after = evaluateOpportunityCandidatesFromCandles("BTCUSDT", byTf);
    assert.deepEqual(before, after);
  });

  it("Case E: symbol propagation — longContext present on 4H", () => {
    const c = wave(80);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const snap = buildStructuralSnapshotFromCandles(byTf, "ETHUSDT");
    assert.notEqual(snap.timeframes["4H"].longContext, null);
  });

  it("rebuilt from candles when current null but cache available", () => {
    const c = wave(100);
    const byTf = { "4H": c, "1H": c, "15M": c, "5M": c };
    const alert = buildStructuralSnapshotFromCandles(byTf);
    const resolved = resolveLongReviewStructuralSnapshot({
      symbol: "BTCUSDT",
      current: null,
      row: null,
      alert,
      candlesByTf: byTf,
    });
    assert.equal(resolved.source, "REBUILT");
    assert.equal(resolved.longContextUnavailable, false);
  });
});
