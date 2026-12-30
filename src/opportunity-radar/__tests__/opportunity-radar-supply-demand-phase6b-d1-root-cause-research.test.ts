import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  buildBtcUsdt4hPhase6bD1RootCauseReport,
  classifyD1RootCause,
  MANUAL_D1,
  researchTraceRawDemandAtBar,
} from "../opportunity-radar-supply-demand-phase6b-d1-root-cause-research";
import { priceIntervalIou } from "../opportunity-radar-supply-demand-phase6a-audit";

function candle(open: number, close: number, t: number, extra?: Partial<Candle>): Candle {
  const hi = Math.max(open, close) + 80;
  const lo = Math.min(open, close) - 80;
  return { time: t, open, high: hi, low: lo, close, volume: 1, ...extra };
}

function series(n: number): Candle[] {
  const out: Candle[] = [];
  let p = 80000;
  const start = Date.parse("2026-09-01T00:00:00.000Z");
  for (let i = 0; i < n; i++) {
    const open = p;
    p += Math.sin(i / 5) * 300;
    out.push(candle(open, p, start + i * 4 * 60 * 60 * 1000));
  }
  return out;
}

describe("S/D Phase 6B D1 root cause research", () => {
  it("manual D1 reference band is fixed for audit", () => {
    assert.equal(MANUAL_D1.zoneLower, 75700);
    assert.equal(MANUAL_D1.zoneUpper, 76500);
  });

  it("research trace returns emits and rejections arrays", () => {
    const candles = series(120);
    const trace = researchTraceRawDemandAtBar(candles, 119);
    assert.ok(Array.isArray(trace.emits));
    assert.ok(Array.isArray(trace.rejections));
  });

  it("classifyD1RootCause prefers detected separate candidate when present", () => {
    const out = classifyD1RootCause({
      productionCandidates: [
        {
          candidateId: "OR_SD_BTCUSDT_4H_PIVOT_STRUCTURE_DEMAND_origin_1",
          type: "DEMAND",
          originTimestamp: "2026-10-16T08:00:00.000Z",
          zoneLower: 75700,
          zoneUpper: 76500,
        } as never,
      ],
      oct16Emits: [],
      oct16Rejections: [],
      bestOct16OriginCandidate: null,
    });
    assert.equal(out.category, "DETECTED_SEPARATE_CANDIDATE");
  });

  it("build report on synthetic candles is deterministic", () => {
    const candles = series(160);
    const a = buildBtcUsdt4hPhase6bD1RootCauseReport(candles);
    const b = buildBtcUsdt4hPhase6bD1RootCauseReport(candles);
    assert.deepEqual(a.rootCause.category, b.rootCause.category);
    assert.ok(a.windowCandles.length >= 0);
  });

  it("IoU helper used for manual vs production geometry", () => {
    const iou = priceIntervalIou(
      { lower: 75700, upper: 76500 },
      { lower: 76465, upper: 77441 }
    );
    assert.ok(iou > 0 && iou < 0.5);
  });
});
