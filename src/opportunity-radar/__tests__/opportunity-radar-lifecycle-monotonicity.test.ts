import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { detectOpportunitiesForSymbol } from "../opportunity-radar-detector";
import {
  activeRecordForChain,
  opportunityChainIdForPattern,
  shouldExpireOpportunityRecord,
} from "../opportunity-radar-lifecycle";
import { ingestOpportunityWithLifecycle } from "../opportunity-radar-scan";
import { createInMemoryOpportunityHistoryStore } from "../opportunity-radar-store";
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
    chochCount: extra?.chochCount ?? 0,
    latestSpineHigh: { kind: "HH", barIndex: 90, price: 110 },
    latestSpineLow: { kind: "HL", barIndex: 80, price: 90 },
    latestHighPair: null,
    latestLowPair: null,
    latestHighPairMetrics: null,
    latestLowPairMetrics: null,
    activeLegMetrics: null,
    latestBosDirection: null,
    latestBosBarIndex: null,
    latestChochDirection: extra?.latestChochDirection ?? null,
    latestChochBarIndex: extra?.latestChochBarIndex ?? null,
    summaryLine: `${timeframeId} ${trend}`,
    location: null,
    liquiditySummary: "BSL 0 · SSL 0",
  };
}

function snap(
  eventSignature: string,
  partial?: Partial<Record<OpportunityRadarTimeframeId, OpportunityTimeframeStructureSnapshot>>
): OpportunityStructuralSnapshot {
  const defaults = {
    "4H": mockTf("4H", "NEUTRAL"),
    "1H": mockTf("1H", "BULLISH"),
    "15M": mockTf("15M", "BULLISH"),
    "5M": mockTf("5M", "NEUTRAL", {
      lowStructureLabels: ["HL", "LL"],
      latestConfirmedSwingType: "LOW",
    }),
  };
  return { eventSignature, timeframes: { ...defaults, ...partial } };
}

function detect(symbol: string, structuralSnapshot: OpportunityStructuralSnapshot, opts?: { previousMarketContext4h?: "NEUTRAL" | "BULLISH" | "BEARISH" | null; nowUtc?: string }) {
  return detectOpportunitiesForSymbol({
    symbol: symbol as "BTCUSDT",
    structuralSnapshot,
    previousMarketContext4h: opts?.previousMarketContext4h ?? null,
    nowUtc: opts?.nowUtc ?? "2026-01-01T00:00:00.000Z",
  });
}

function ingest(store: ReturnType<typeof createInMemoryOpportunityHistoryStore>, record: NonNullable<ReturnType<typeof detect>>) {
  return ingestOpportunityWithLifecycle(store, record);
}

describe("opportunity-radar phase 4.1 — lifecycle monotonicity", () => {
  const chainId = "BTCUSDT:PULLBACK_BULLISH";

  it("Test 1 — DEVELOPING → WATCH: WATCH active", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const dev = detect("BTCUSDT", snap("dev"));
    assert.ok(dev);
    ingest(store, dev);
    const watch = detect("BTCUSDT", snap("watch", { "5M": mockTf("5M", "BEARISH") }));
    assert.equal(watch?.alertLevel, "WATCH");
    const ing = ingest(store, watch!);
    assert.equal(ing.accepted, true);
    const active = activeRecordForChain(store.list(), chainId);
    assert.equal(active?.alertLevel, "WATCH");
  });

  it("Test 2 — WATCH → IMPORTANT: IMPORTANT active", () => {
    const store = createInMemoryOpportunityHistoryStore();
    ingest(store, detect("BTCUSDT", snap("watch", { "5M": mockTf("5M", "BEARISH") }))!);
    const imp = detect(
      "BTCUSDT",
      snap("imp", {
        "5M": mockTf("5M", "BEARISH", {
          latestChochDirection: "UP",
          latestChochBarIndex: 98,
          chochCount: 1,
        }),
      })
    );
    assert.equal(imp?.alertLevel, "IMPORTANT");
    ingest(store, imp!);
    assert.equal(activeRecordForChain(store.list(), chainId)?.alertLevel, "IMPORTANT");
  });

  it("Test 3 — IMPORTANT → WATCH: no new WATCH, IMPORTANT stays ACTIVE", () => {
    const store = createInMemoryOpportunityHistoryStore();
    ingest(store, detect("BTCUSDT", snap("watch", { "5M": mockTf("5M", "BEARISH") }))!);
    ingest(
      store,
      detect(
        "BTCUSDT",
        snap("imp", {
          "5M": mockTf("5M", "BEARISH", {
            latestChochDirection: "UP",
            latestChochBarIndex: 98,
            chochCount: 1,
          }),
        })
      )!
    );
    const nBefore = store.list().length;
    const watchAgain = detect("BTCUSDT", snap("watch-dup", { "5M": mockTf("5M", "BEARISH") }));
    const ing = ingest(store, watchAgain!);
    assert.equal(ing.downgradeSuppressed, true);
    assert.equal(ing.accepted, false);
    assert.equal(store.list().length, nBefore);
    assert.equal(activeRecordForChain(store.list(), chainId)?.alertLevel, "IMPORTANT");
  });

  it("Test 4 — HIGH_ATTENTION → IMPORTANT: no new IMPORTANT", () => {
    const store = createInMemoryOpportunityHistoryStore();
    ingest(store, detect("BTCUSDT", snap("watch", { "5M": mockTf("5M", "BEARISH") }))!);
    ingest(
      store,
      detect(
        "BTCUSDT",
        snap("ha", {
          "4H": mockTf("4H", "BULLISH"),
          "5M": mockTf("5M", "BEARISH", {
            latestChochDirection: "UP",
            latestChochBarIndex: 98,
            chochCount: 1,
          }),
        }),
        { previousMarketContext4h: "NEUTRAL" }
      )!
    );
    assert.equal(activeRecordForChain(store.list(), chainId)?.alertLevel, "HIGH_ATTENTION");
    const imp = detect(
      "BTCUSDT",
      snap("imp-only", {
        "5M": mockTf("5M", "BEARISH", {
          latestChochDirection: "UP",
          latestChochBarIndex: 98,
          chochCount: 1,
        }),
      })
    );
    const ing = ingest(store, imp!);
    assert.equal(ing.downgradeSuppressed, true);
    assert.equal(activeRecordForChain(store.list(), chainId)?.alertLevel, "HIGH_ATTENTION");
  });

  it("Test 5 — HIGH_ATTENTION → WATCH: no new WATCH", () => {
    const store = createInMemoryOpportunityHistoryStore();
    ingest(store, detect("BTCUSDT", snap("watch", { "5M": mockTf("5M", "BEARISH") }))!);
    ingest(
      store,
      detect(
        "BTCUSDT",
        snap("ha", {
          "4H": mockTf("4H", "BULLISH"),
          "5M": mockTf("5M", "BEARISH", {
            latestChochDirection: "UP",
            latestChochBarIndex: 98,
            chochCount: 1,
          }),
        }),
        { previousMarketContext4h: "NEUTRAL" }
      )!
    );
    const ing = ingest(store, detect("BTCUSDT", snap("watch2", { "5M": mockTf("5M", "BEARISH") }))!);
    assert.equal(ing.downgradeSuppressed, true);
    assert.equal(activeRecordForChain(store.list(), chainId)?.alertLevel, "HIGH_ATTENTION");
  });

  it("Test 6 — IMPORTANT → same IMPORTANT fingerprint: duplicate", () => {
    const store = createInMemoryOpportunityHistoryStore();
    ingest(store, detect("BTCUSDT", snap("watch", { "5M": mockTf("5M", "BEARISH") }))!);
    const impSnap = snap("imp", {
      "5M": mockTf("5M", "BEARISH", {
        latestChochDirection: "UP",
        latestChochBarIndex: 98,
        chochCount: 1,
      }),
    });
    ingest(store, detect("BTCUSDT", impSnap)!);
    const ing = ingest(store, detect("BTCUSDT", impSnap)!);
    assert.equal(ing.duplicate, true);
    assert.equal(ing.downgradeSuppressed, false);
  });

  it("Test 7 — IMPORTANT → HIGH_ATTENTION: new HA, IMPORTANT expired", () => {
    const store = createInMemoryOpportunityHistoryStore();
    ingest(store, detect("BTCUSDT", snap("watch", { "5M": mockTf("5M", "BEARISH") }))!);
    const imp = detect(
      "BTCUSDT",
      snap("imp", {
        "5M": mockTf("5M", "BEARISH", {
          latestChochDirection: "UP",
          latestChochBarIndex: 98,
          chochCount: 1,
        }),
      })
    );
    ingest(store, imp!);
    const impId = store.list().find((r) => r.alertLevel === "IMPORTANT")!.id;
    const ha = detect(
      "BTCUSDT",
      snap("ha", {
        "4H": mockTf("4H", "BULLISH"),
        "5M": mockTf("5M", "BEARISH", {
          latestChochDirection: "UP",
          latestChochBarIndex: 98,
          chochCount: 1,
        }),
      }),
      { previousMarketContext4h: "NEUTRAL" }
    );
    const ing = ingest(store, ha!);
    assert.equal(ing.accepted, true);
    const impRecord = store.list().find((r) => r.id === impId)!;
    assert.equal(impRecord.lifecyclePhase, "EXPIRED");
    assert.equal(activeRecordForChain(store.list(), chainId)?.alertLevel, "HIGH_ATTENTION");
    assert.equal(activeRecordForChain(store.list(), chainId)?.chainId, chainId);
  });

  it("Test 8 — IMPORTANT → structural invalidation: IMPORTANT expired", () => {
    const store = createInMemoryOpportunityHistoryStore();
    ingest(store, detect("BTCUSDT", snap("watch", { "5M": mockTf("5M", "BEARISH") }))!);
    ingest(
      store,
      detect(
        "BTCUSDT",
        snap("imp", {
          "5M": mockTf("5M", "BEARISH", {
            latestChochDirection: "UP",
            latestChochBarIndex: 98,
            chochCount: 1,
          }),
        })
      )!
    );
    const broken = snap("broken", {
      "1H": mockTf("1H", "BEARISH"),
      "15M": mockTf("15M", "BULLISH"),
    });
    const active = activeRecordForChain(store.list(), chainId)!;
    assert.equal(shouldExpireOpportunityRecord(active, broken), true);
    store.expireRecordsMatching((r) => shouldExpireOpportunityRecord(r, broken));
    assert.equal(activeRecordForChain(store.list(), chainId), null);
  });

  it("Test 9 — after expiration, new valid opportunity can start new chain sequence", () => {
    const store = createInMemoryOpportunityHistoryStore();
    ingest(store, detect("BTCUSDT", snap("dev1"))!);
    const maxSeq1 = Math.max(...store.list().map((r) => r.chainSequence ?? 0));
    store.expireRecordsMatching(() => true);
    ingest(store, detect("BTCUSDT", snap("dev2"))!);
    const dev2 = activeRecordForChain(store.list(), chainId)!;
    assert.ok(dev2.chainSequence! > maxSeq1);
    assert.equal(dev2.alertLevel, "SETUP_DEVELOPING");
  });

  it("Test 10 — historical alert snapshots remain immutable after later scans", () => {
    const store = createInMemoryOpportunityHistoryStore();
    const devSnap = snap("imm-dev");
    ingest(store, detect("BTCUSDT", devSnap)!);
    const devId = store.list()[0]!.id;
    const m5AtCreate = store.list()[0]!.alertSnapshot.timeframes["5M"].trendContext;
    ingest(store, detect("BTCUSDT", snap("watch", { "5M": mockTf("5M", "BEARISH") }))!);
    ingest(
      store,
      detect(
        "BTCUSDT",
        snap("imp", {
          "5M": mockTf("5M", "BEARISH", {
            latestChochDirection: "UP",
            latestChochBarIndex: 98,
            chochCount: 1,
          }),
        })
      )!
    );
    ingest(store, detect("BTCUSDT", snap("watch-dup", { "5M": mockTf("5M", "BEARISH") }))!);
    const devRecord = store.list().find((r) => r.id === devId)!;
    assert.equal(devRecord.alertSnapshot.timeframes["5M"].trendContext, m5AtCreate);
    assert.equal(devRecord.alertSnapshot.eventSignature, "imm-dev");
    assert.equal(opportunityChainIdForPattern(devRecord.symbol, devRecord.patternId), chainId);
  });
});
