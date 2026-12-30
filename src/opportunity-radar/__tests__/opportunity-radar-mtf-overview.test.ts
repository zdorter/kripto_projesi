import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { OPPORTUNITY_RADAR_SYMBOLS } from "../opportunity-radar-config";
import {
  buildSymbolOverviewRow,
  classifyMtfOverviewContext,
  filterOverviewRows,
  formatLocationOverviewLabel,
  formatTrendCompact,
  pickOverviewEventLabel,
  rowMatchesFilter,
} from "../opportunity-radar-mtf-overview";
import { buildEmptyOverviewModel } from "../opportunity-radar-mtf-overview";
import {
  attachChainMetadata,
  nextChainSequence,
  shouldExpireOpportunityRecord,
} from "../opportunity-radar-lifecycle";
import {
  createInMemoryOpportunityHistoryStore,
  ingestOpportunityIfNew,
} from "../opportunity-radar-store";
import { ingestOpportunityWithLifecycle } from "../opportunity-radar-scan";
import { detectOpportunitiesForSymbol } from "../opportunity-radar-detector";
import { assertNoForbiddenOpportunityKeys } from "../opportunity-radar-forbidden";
import type {
  OpportunityRadarTimeframeId,
  OpportunityStructuralSnapshot,
  OpportunityTimeframeStructureSnapshot,
} from "../opportunity-radar-types";

function mockTf(
  timeframeId: OpportunityRadarTimeframeId,
  trend: "BULLISH" | "BEARISH" | "NEUTRAL",
  extra?: Partial<OpportunityTimeframeStructureSnapshot>
): OpportunityTimeframeStructureSnapshot {
  return {
    timeframeId,
    trendContext: trend,
    evaluationBarIndex: 99,
    evaluationTimestampUtc: "2026-01-01T00:00:00.000Z",
    evaluationPrice: 100,
    highStructureLabels: extra?.highStructureLabels ?? ["HH"],
    lowStructureLabels: extra?.lowStructureLabels ?? ["HL"],
    latestConfirmedSwingType: extra?.latestConfirmedSwingType ?? "LOW",
    structurePairCount: 1,
    bosCount: 0,
    chochCount: 0,
    latestSpineHigh: { kind: "HH", barIndex: 90, price: 110 },
    latestSpineLow: { kind: "HL", barIndex: 80, price: 90 },
    latestHighPair: extra?.latestHighPair ?? null,
    latestLowPair: extra?.latestLowPair ?? null,
    latestHighPairMetrics: extra?.latestHighPairMetrics ?? null,
    latestLowPairMetrics: extra?.latestLowPairMetrics ?? null,
    activeLegMetrics: extra?.activeLegMetrics ?? null,
    latestBosDirection: extra?.latestBosDirection ?? null,
    latestBosBarIndex: extra?.latestBosBarIndex ?? null,
    latestChochDirection: extra?.latestChochDirection ?? null,
    latestChochBarIndex: extra?.latestChochBarIndex ?? null,
    summaryLine: `${timeframeId} ${trend}`,
    location: extra?.location ?? {
      timeframeId,
      classification: "LOWER_STRUCTURE_REGION",
      referenceSh: 110,
      referenceSl: 90,
      referenceShBar: 90,
      referenceSlBar: 80,
      source: "MSL-9F_CHART_SPINE",
      note: "test",
    },
    liquiditySummary: "BSL 1 · SSL 1 · EQH 0 · EQL 0 · Pools 0",
  };
}

function mockSnap(
  partial?: Partial<Record<OpportunityRadarTimeframeId, OpportunityTimeframeStructureSnapshot>>
): OpportunityStructuralSnapshot {
  const defaults = {
    "4H": mockTf("4H", "NEUTRAL"),
    "1H": mockTf("1H", "NEUTRAL"),
    "15M": mockTf("15M", "NEUTRAL"),
    "5M": mockTf("5M", "NEUTRAL"),
  };
  return { eventSignature: "sig", timeframes: { ...defaults, ...partial } };
}

describe("opportunity-radar phase 3 — MTF overview", () => {
  it("empty overview includes all 9 symbols", () => {
    const m = buildEmptyOverviewModel();
    assert.equal(m.rows.length, 9);
    assert.deepEqual(
      m.rows.map((r) => r.symbol),
      [...OPPORTUNITY_RADAR_SYMBOLS]
    );
  });

  it("symbol without opportunity still appears with trends", () => {
    const snap = mockSnap({
      "1H": mockTf("1H", "BULLISH"),
      "15M": mockTf("15M", "BULLISH"),
      "5M": mockTf("5M", "NEUTRAL"),
    });
    const row = buildSymbolOverviewRow({
      symbol: "BTCUSDT",
      scanStatus: "OK",
      structuralSnapshot: snap,
      liveDetectedRecord: null,
      latestStoredRecord: null,
    });
    assert.equal(row.currentOpportunityLevel, null);
    assert.equal(formatTrendCompact(row.trend1h), "BULL");
    assert.equal(row.mtfContext, "ALIGNED");
  });

  it("data failure is not represented as NEUTRAL trends", () => {
    const row = buildSymbolOverviewRow({
      symbol: "ETHUSDT",
      scanStatus: "DATA_ERROR",
      scanError: "network",
      structuralSnapshot: null,
      liveDetectedRecord: null,
      latestStoredRecord: null,
    });
    assert.equal(row.scanStatus, "DATA_ERROR");
    assert.equal(row.trend4h, null);
    assert.equal(formatTrendCompact(row.trend4h), "—");
  });

  it("context classification counter-trend and conflict", () => {
    const counter = mockSnap({
      "4H": mockTf("4H", "BEARISH"),
      "1H": mockTf("1H", "BULLISH"),
      "15M": mockTf("15M", "BULLISH"),
    });
    assert.equal(classifyMtfOverviewContext(counter), "COUNTER-TREND");

    const conflict = mockSnap({
      "4H": mockTf("4H", "NEUTRAL"),
      "1H": mockTf("1H", "BULLISH"),
      "15M": mockTf("15M", "BEARISH"),
    });
    assert.equal(classifyMtfOverviewContext(conflict), "CONFLICT");
  });

  it("location label includes source timeframe", () => {
    const label = formatLocationOverviewLabel(
      mockSnap({
        "1H": mockTf("1H", "BULLISH", {
          location: {
            timeframeId: "1H",
            classification: "UPPER_STRUCTURE_REGION",
            referenceSh: 1,
            referenceSl: 2,
            referenceShBar: 1,
            referenceSlBar: 2,
            source: "x",
            note: "y",
          },
        }),
      })
    );
    assert.equal(label, "1H UPPER");
  });

  it("liquidity summary is descriptive only", () => {
    const row = buildSymbolOverviewRow({
      symbol: "SOLUSDT",
      scanStatus: "OK",
      structuralSnapshot: mockSnap(),
      liveDetectedRecord: null,
      latestStoredRecord: null,
    });
    assert.match(row.liquidityLabel, /BSL/);
  });

  it("event uses confirmed structure labels", () => {
    const label = pickOverviewEventLabel(
      mockSnap({
        "5M": mockTf("5M", "NEUTRAL", {
          highStructureLabels: ["LH", "HH"],
          lowStructureLabels: ["HL", "LL"],
          latestChochDirection: null,
        }),
      })
    );
    assert.equal(label, "5M LL");
  });

  it("opportunity filters hide non-matching rows except ALL", () => {
    const rows = [
      buildSymbolOverviewRow({
        symbol: "BTCUSDT",
        scanStatus: "OK",
        structuralSnapshot: mockSnap(),
        liveDetectedRecord: null,
        latestStoredRecord: null,
      }),
      buildSymbolOverviewRow({
        symbol: "ETHUSDT",
        scanStatus: "OK",
        structuralSnapshot: mockSnap(),
        liveDetectedRecord: {
          schemaVersion: "1.0",
          id: "x",
          createdAtUtc: "t",
          symbol: "ETHUSDT",
          alertLevel: "WATCH",
          patternId: "PULLBACK_WATCH_BULLISH",
          reviewType: "BOTH",
          contextLabel: "ALIGNED",
          marketContext4h: "NEUTRAL",
          activeSetup1h: "BULLISH",
          activeSetup15m: "BULLISH",
          lowerTfDevelopment5m: "BEARISH",
          alertSnapshot: mockSnap(),
          reason: "r",
          whatToCheck: "w",
          whyGenerated: "y",
        },
        latestStoredRecord: null,
      }),
    ];
    rows[1] = { ...rows[1]!, currentOpportunityLevel: "WATCH" };
    assert.equal(filterOverviewRows(rows, "ALL").length, 2);
    assert.equal(filterOverviewRows(rows, "WATCH").length, 1);
    assert.equal(rowMatchesFilter(rows[0]!, "WATCH"), false);
  });

  it("lifecycle chain metadata and expiration", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const snap = mockSnap({
      "1H": mockTf("1H", "BULLISH"),
      "15M": mockTf("15M", "BULLISH"),
      "5M": mockTf("5M", "NEUTRAL", { lowStructureLabels: ["LL"], latestConfirmedSwingType: "LOW" }),
    });
    const dev = detectOpportunitiesForSymbol({
      symbol: "ETHUSDT",
      structuralSnapshot: snap,
      nowUtc: "2026-01-01T00:00:00.000Z",
    });
    assert.ok(dev);
    ingestOpportunityWithLifecycle(store, dev!);
    const active = store.lastActiveForSymbol("ETHUSDT");
    assert.ok(active?.chainId?.includes("PULLBACK_BULLISH"));

    const broken = mockSnap({
      "1H": mockTf("1H", "BEARISH"),
      "15M": mockTf("15M", "BULLISH"),
    });
    assert.equal(shouldExpireOpportunityRecord(active!, broken), true);
    store.expireRecordsMatching((r) => shouldExpireOpportunityRecord(r, broken));
    assert.equal(store.lastActiveForSymbol("ETHUSDT"), null);
  });

  it("DEVELOPING → WATCH chain sequence increments", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const chainId = "BTCUSDT:PULLBACK_BULLISH";
    assert.equal(nextChainSequence(store.list(), chainId), 1);
    const r1 = attachChainMetadata(
      {
        schemaVersion: "1.0",
        id: "a",
        createdAtUtc: "t",
        symbol: "BTCUSDT",
        alertLevel: "SETUP_DEVELOPING",
        patternId: "PULLBACK_DEVELOPING_BULLISH",
        reviewType: "BOTH",
        contextLabel: "ALIGNED",
        marketContext4h: "NEUTRAL",
        activeSetup1h: "BULLISH",
        activeSetup15m: "BULLISH",
        lowerTfDevelopment5m: "NEUTRAL",
        alertSnapshot: mockSnap(),
        reason: "r",
        whatToCheck: "w",
        whyGenerated: "y",
      },
      1
    );
    ingestOpportunityIfNew(store, r1);
    assert.equal(nextChainSequence(store.list(), chainId), 2);
  });

  it("alert snapshot immutability preserved in store append", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const snap = mockSnap();
    const r = attachChainMetadata(
      {
        schemaVersion: "1.0",
        id: "imm",
        createdAtUtc: "t",
        symbol: "BNBUSDT",
        alertLevel: "WATCH",
        patternId: "PULLBACK_WATCH_BULLISH",
        reviewType: "BOTH",
        contextLabel: "ALIGNED",
        marketContext4h: "NEUTRAL",
        activeSetup1h: "BULLISH",
        activeSetup15m: "BULLISH",
        lowerTfDevelopment5m: "BEARISH",
        alertSnapshot: snap,
        reason: "r",
        whatToCheck: "w",
        whyGenerated: "y",
      },
      1
    );
    store.append(r);
    snap.eventSignature = "MUTATED";
    assert.notEqual(store.list()[0]!.alertSnapshot.eventSignature, "MUTATED");
  });

  it("no forbidden trading fields on overview-built record", () => {
    const opp = detectOpportunitiesForSymbol({
      symbol: "LINKUSDT",
      structuralSnapshot: mockSnap({
        "1H": mockTf("1H", "BULLISH"),
        "15M": mockTf("15M", "BULLISH"),
        "5M": mockTf("5M", "BEARISH"),
      }),
    });
    assert.doesNotThrow(() => assertNoForbiddenOpportunityKeys(opp));
  });
});
