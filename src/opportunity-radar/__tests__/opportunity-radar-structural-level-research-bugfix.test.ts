import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  classifyManualBandExplanation,
  classifySdConfluenceForSsr,
  clusterConsecutiveTouchBars,
  computeCandidateMetrics,
  dedupeStructuralCandidates,
  generateSwingStructuralCandidates,
  isSupplyDemandActiveAtEval,
  maximumFavorableExcursionAtr,
} from "../opportunity-radar-structural-level-research";
import type { SupplyDemandCandidate } from "../opportunity-radar-supply-demand-types";
import { closedEvaluationBarIndex } from "../opportunity-radar-config";

function c(open: number, close: number, t: number, lo?: number, hi?: number): Candle {
  return {
    time: t,
    open,
    close,
    low: lo ?? Math.min(open, close) - 50,
    high: hi ?? Math.max(open, close) + 50,
    volume: 1,
  };
}

describe("Phase 7 SSR bug-fix regressions", () => {
  it("P7-AUD-001: swing identity uses origin index (legacy price-bucket keys collide)", () => {
    const legacyBucketKey = (side: string, midpoint: number, atr: number) =>
      `${side}|${Math.round(midpoint / (atr * 0.25))}`;
    const atr = 1000;
    const k1 = legacyBucketKey("SUPPORT", 76000, atr);
    const k2 = legacyBucketKey("SUPPORT", 76050, atr);
    assert.equal(k1, k2, "legacy bug: distinct origins share bucket key");
    const originKey1 = "SUPPORT|origin_10";
    const originKey2 = "SUPPORT|origin_50";
    assert.notEqual(originKey1, originKey2);
    const start = Date.parse("2026-09-01T00:00:00.000Z");
    const candles: Candle[] = [];
    let p = 80000;
    for (let i = 0; i < 200; i++) {
      const o = p;
      p += Math.sin(i / 6) * 500;
      candles.push(c(o, p, start + i * 4 * 60 * 60 * 1000));
    }
    const evalBar = closedEvaluationBarIndex(candles.length);
    const raw = generateSwingStructuralCandidates("BTCUSDT", "4H", candles, evalBar);
    const origins = new Set(raw.map((r) => r.originIndex));
    assert.equal(raw.length, origins.size);
  });

  it("P7-AUD-003: consecutive wick bars count as one visit", () => {
    assert.deepEqual(clusterConsecutiveTouchBars([5, 6, 7, 10, 11]), [5, 10]);
  });

  it("P7-AUD-002: MFE uses touch-bar ATR not eval ATR", () => {
    const candles = [
      c(100, 100, 1, 90, 110),
      c(100, 100, 2, 95, 105),
      c(100, 130, 3, 95, 135),
    ];
    const lowAtr = maximumFavorableExcursionAtr(candles, 1, "SUPPORT", 2, 10);
    const highAtr = maximumFavorableExcursionAtr(candles, 1, "SUPPORT", 2, 100);
    assert.ok(lowAtr != null && highAtr != null);
    assert.ok(lowAtr > highAtr);
  });

  it("P7-AUD-004: breakRate is candidate broken flag not bar count", () => {
    const candles = [
      c(80000, 80000, 1, 79900, 80100),
      c(80000, 80000, 2, 79900, 80100),
      c(80000, 79000, 3, 78800, 80100),
      c(79000, 79000, 4, 78800, 80100),
    ];
    const cand = {
      candidateId: "x",
      side: "SUPPORT" as const,
      formedAtBar: 1,
      formationAtr: 500,
      range: { lower: 79500, upper: 79600, midpoint: 79550 },
    };
    const m = computeCandidateMetrics(cand as never, candles, 3, []);
    assert.equal(m.broken, true);
    assert.equal(m.breakCount, 1);
  });

  it("P7-AUD-006: D2 high IoU prefers S/D not SSR", () => {
    const d2 = classifyManualBandExplanation({
      bandId: "D2",
      wickVisitCount: 5,
      reactionCount05Win12: 4,
      iouWithBestDemand: 0.83,
      structuralCandidateExists: true,
      bestDemandActive: true,
    });
    assert.equal(d2.bestExplanation, "CONFLUENCE");
  });

  it("P7-AUD-007: confluence requires matching symbol/timeframe and tracks active SD", () => {
    const candidate = {
      candidateId: "c",
      symbol: "BTCUSDT" as const,
      timeframeId: "4H" as const,
      side: "SUPPORT" as const,
      range: { lower: 100, upper: 110, midpoint: 105 },
      formationAtr: 10,
      formedAtBar: 1,
    };
    const brokenSd = {
      type: "DEMAND",
      symbol: "BTCUSDT",
      timeframeId: "4H",
      zoneLower: 99,
      zoneUpper: 111,
      lifecycleState: "BROKEN",
      candidateId: "sd1",
    } as SupplyDemandCandidate;
    const activeSd = {
      ...brokenSd,
      lifecycleState: "ACTIVE",
      candidateId: "sd2",
    } as SupplyDemandCandidate;
    const wrongSymbol = { ...activeSd, symbol: "ETHUSDT" as const, candidateId: "sd3" } as SupplyDemandCandidate;
    const r = classifySdConfluenceForSsr(candidate as never, [brokenSd, activeSd, wrongSymbol]);
    assert.equal(r.confluenceClass, "ACTIVE_SD_CONFLUENCE");
    assert.deepEqual(r.overlappingActiveSdIds, ["sd2"]);
    assert.ok(isSupplyDemandActiveAtEval(activeSd));
    assert.equal(isSupplyDemandActiveAtEval(brokenSd), false);
  });

  it("touch visit scenarios: leave and return", () => {
    const bars = [1, 2, 4, 5];
    assert.deepEqual(clusterConsecutiveTouchBars(bars), [1, 4]);
  });

  it("dedup preserves symbol/timeframe side isolation", () => {
    const base = {
      side: "SUPPORT" as const,
      symbol: "BTCUSDT" as const,
      timeframeId: "4H" as const,
      formationAtr: 1000,
      range: { lower: 76000, upper: 76100, midpoint: 76050 },
    };
    const d = dedupeStructuralCandidates(
      [
        { ...base, candidateId: "a", formedAtBar: 10 },
        { ...base, candidateId: "b", formedAtBar: 20, range: { lower: 76020, upper: 76120, midpoint: 76070 } },
      ] as never,
      0.35,
      1000
    );
    assert.equal(d.length, 1);
  });
});
