import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Candle } from "../../wave/types";
import {
  OPPORTUNITY_RADAR_4H_CANDLE_LIMIT,
  OPPORTUNITY_RADAR_CANDLE_LIMIT,
  opportunityRadarCandleLimitForTimeframe,
} from "../opportunity-radar-config";
import { fetchOpportunityRadarCandles } from "../opportunity-radar-evaluator";
import type { OhlcvProvider } from "../../providers/ohlcv";
import type { OpportunityRadarSymbol } from "../opportunity-radar-types";
import { buildPhase18WindowValidationReport } from "../opportunity-radar-bullish-reclaim-phase18-window-validation";
import { buildHistoricalReclaimChartMarkers } from "../opportunity-radar-bullish-reclaim-descriptive-panel";
import { detectBullishReclaimCandidates } from "../opportunity-radar-bullish-reclaim-research";
import { buildPhase17CombinedContextReport } from "../opportunity-radar-bullish-reclaim-phase17-combined-context";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../opportunity-radar-config";

describe("phase-18 application 4H window", () => {
  it("4H limit is 1000; LTF remains 300", () => {
    assert.equal(OPPORTUNITY_RADAR_4H_CANDLE_LIMIT, 1000);
    assert.equal(opportunityRadarCandleLimitForTimeframe("4H"), 1000);
    assert.equal(opportunityRadarCandleLimitForTimeframe("1H"), OPPORTUNITY_RADAR_CANDLE_LIMIT);
    assert.equal(opportunityRadarCandleLimitForTimeframe("15M"), 300);
    assert.equal(opportunityRadarCandleLimitForTimeframe("5M"), 300);
  });

  it("fetchOpportunityRadarCandles requests 1000 for 4h only", async () => {
    const limits: Record<string, number> = {};
    const provider: OhlcvProvider = {
      async getCandles(_symbol, interval, limit) {
        limits[interval] = limit;
        return [] as Candle[];
      },
    };
    await fetchOpportunityRadarCandles(provider, "BTCUSDT");
    assert.equal(limits["4h"], 1000);
    assert.equal(limits["1h"], 300);
    assert.equal(limits["15m"], 300);
    assert.equal(limits["5m"], 300);
  });
});

describe("phase-18 T0 vs T1 research", () => {
  it("phase 18 report includes application window metadata", () => {
    const sym = "BTCUSDT";
    const map = { BTCUSDT: [] as Candle[] } as Record<OpportunityRadarSymbol, readonly Candle[]>;
    for (const s of OPPORTUNITY_RADAR_SYMBOLS) {
      if (s !== sym) {
        map[s] = [];
      }
    }
    const r = buildPhase18WindowValidationReport(map);
    assert.equal(r.applicationWindow.opportunityRadar4hCandleLimit, 1000);
    assert.equal(r.tiers.length, 2);
  });

  it("detector and phase 15 markers unchanged", () => {
    const candles: Candle[] = [];
    let t = 1_700_000_000_000;
    for (let i = 0; i < 90; i++) {
      candles.push({
        time: t,
        open: 100,
        high: 101,
        low: 99,
        close: 100.5,
        volume: 1,
      });
      t += 14_400_000;
    }
    const before = detectBullishReclaimCandidates({
      symbol: "BTCUSDT",
      candles,
      includeDemandContext: false,
    });
    const histBefore = buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true);
    buildPhase18WindowValidationReport({ BTCUSDT: candles } as Record<
      OpportunityRadarSymbol,
      readonly Candle[]
    >);
    const after = detectBullishReclaimCandidates({
      symbol: "BTCUSDT",
      candles,
      includeDemandContext: false,
    });
    assert.deepEqual(after.length, before.length);
    assert.deepEqual(buildHistoricalReclaimChartMarkers("BTCUSDT", candles, true), histBefore);
  });

  it("integration JSON when present", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { existsSync, readFileSync } = require("node:fs") as typeof import("node:fs");
    const path = "out/or-bullish-reclaim-phase18-window-validation.json";
    if (!existsSync(path)) {
      return;
    }
    const j = JSON.parse(readFileSync(path, "utf8")) as { schemaVersion: string };
    assert.match(j.schemaVersion, /PHASE18/);
  });
});

describe("phase-17 regression", () => {
  it("phase 17 module still builds on empty map", () => {
    const map = {} as Record<OpportunityRadarSymbol, readonly Candle[]>;
    for (const s of OPPORTUNITY_RADAR_SYMBOLS) {
      map[s] = [];
    }
    const r = buildPhase17CombinedContextReport(map);
    assert.equal(r.tierValidation.length, 4);
  });
});
