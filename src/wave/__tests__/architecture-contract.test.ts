/**
 * Architecture contract tests — document and guard layer boundaries.
 * Production algorithms must not be changed to satisfy these tests.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DEMO_OHLCV, DEMO_WAVE_ENGINE_OPTIONS } from "../../browser/demo-ohlcv";
import {
  filterClosedKlines,
  mapBinanceKlinesResponse,
  normalizeCandleOrder,
} from "../../providers/binance-ohlcv";
import { analyzeWaveWithDiagnostics } from "../analysis-pipeline";
import { DEFAULT_SWING_CONFIG } from "../types";
import { runSwingCalibration } from "../swing-calibration";
import { runWaveStability } from "../wave-stability";
import { analyzeMultiTimeframe } from "../multi-timeframe";
import { buildCandidateWaveHierarchy } from "../wave-hierarchy";
import {
  buildWaveScenarios,
  mapEngineStatusToScenarioStatus,
  resolveScenarioInvalidation,
} from "../wave-scenarios";
import type { WavePresentationState } from "../presentation-state";
import type { WaveCandidate } from "../types";
import { buildEntryPlanFromSetup } from "../setup/entry-plan";
import { SETUP_SCHEMA_VERSION } from "../setup/setup-types";
import type { SetupCandidate } from "../setup/setup-types";

function klineRow(
  openTime: number,
  o: number,
  h: number,
  l: number,
  c: number,
  vol: number,
  closeTime: number
): unknown[] {
  return [openTime, String(o), String(h), String(l), String(c), String(vol), closeTime];
}

function waveSnapshot(analysis: ReturnType<typeof analyzeWaveWithDiagnostics>["analysis"]) {
  return analysis.waves.map((w) => ({
    label: w.label,
    status: w.status,
    startIndex: w.startIndex,
    endIndex: w.endIndex,
    confidence: w.confidence,
    invalidationPrice: w.invalidationPrice,
  }));
}

describe("architecture contract", () => {
  describe("A — determinism", () => {
    it("analysis pipeline is bitwise-repeatable on DEMO fixture", () => {
      const a = analyzeWaveWithDiagnostics(DEMO_OHLCV, DEMO_WAVE_ENGINE_OPTIONS);
      const b = analyzeWaveWithDiagnostics(DEMO_OHLCV, DEMO_WAVE_ENGINE_OPTIONS);
      assert.deepEqual(waveSnapshot(a.analysis), waveSnapshot(b.analysis));
      assert.deepEqual(a.presentation, b.presentation);
      assert.deepEqual(a.diagnostics, b.diagnostics);
    });

    it("MTF + hierarchy + scenarios are repeatable for same candles", () => {
      const mtf1 = analyzeMultiTimeframe(DEMO_OHLCV, DEMO_OHLCV, undefined, {
        higherEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
        lowerEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
      });
      const mtf2 = analyzeMultiTimeframe(DEMO_OHLCV, DEMO_OHLCV, undefined, {
        higherEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
        lowerEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
      });
      const h1 = buildCandidateWaveHierarchy(mtf1, DEMO_OHLCV, DEMO_OHLCV);
      const h2 = buildCandidateWaveHierarchy(mtf2, DEMO_OHLCV, DEMO_OHLCV);
      const s1 = buildWaveScenarios(mtf1.higherTimeframe, { multiTimeframe: mtf1, hierarchy: h1 });
      const s2 = buildWaveScenarios(mtf1.higherTimeframe, { multiTimeframe: mtf2, hierarchy: h2 });
      assert.deepEqual(mtf1, mtf2);
      assert.deepEqual(h1, h2);
      assert.deepEqual(s1, s2);
    });

    it("calibration and stability outputs are stable across runs", () => {
      const c1 = runSwingCalibration(DEMO_OHLCV);
      const c2 = runSwingCalibration(DEMO_OHLCV);
      const st1 = runWaveStability(DEMO_OHLCV);
      const st2 = runWaveStability(DEMO_OHLCV);
      assert.deepEqual(
        c1.summaries.map((s) => s.confirmedSwingCount),
        c2.summaries.map((s) => s.confirmedSwingCount)
      );
      assert.deepEqual(st1.summary, st2.summary);
    });
  });

  describe("B — wave status contract", () => {
    it("scenario status enum is disjoint from engine WaveStatus literals", () => {
      const engineStatuses = new Set(["POTENTIAL", "CONFIRMED", "INVALIDATED"]);
      const scenarioStatuses = new Set(["ACTIVE", "INVALIDATED", "INSUFFICIENT_CONTEXT"]);
      assert.equal(engineStatuses.has("ACTIVE" as never), false);
      assert.equal(scenarioStatuses.has("POTENTIAL" as never), false);
    });

    it("INVALIDATED engine leg maps to INVALIDATED scenario, not ACTIVE", () => {
      assert.equal(
        mapEngineStatusToScenarioStatus("INVALIDATED", true),
        "INVALIDATED"
      );
      assert.notEqual(
        mapEngineStatusToScenarioStatus("INVALIDATED", true),
        "ACTIVE"
      );
    });

    it("POTENTIAL engine leg does not auto-become CONFIRMED at scenario layer", () => {
      const mtf = analyzeMultiTimeframe(DEMO_OHLCV, DEMO_OHLCV, undefined, {
        higherEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
        lowerEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
      });
      const scenarios = buildWaveScenarios(mtf.higherTimeframe);
      for (const s of scenarios.scenarios) {
        if (s.engineStatus === "POTENTIAL") {
          assert.ok(["ACTIVE", "INSUFFICIENT_CONTEXT"].includes(s.status));
          assert.notEqual(s.status, "CONFIRMED" as never);
        }
        if (s.engineStatus === "INVALIDATED") {
          assert.equal(s.status, "INVALIDATED");
        }
      }
    });
  });

  describe("C — confidence contract", () => {
    it("presentation ruleConformanceScore equals analysis.confidence (same source)", () => {
      const { analysis, presentation } = analyzeWaveWithDiagnostics(
        DEMO_OHLCV,
        DEMO_WAVE_ENGINE_OPTIONS
      );
      assert.equal(presentation.ruleConformanceScore, analysis.confidence);
    });

    it("presentation carries non-probability disclaimer", () => {
      const { presentation } = analyzeWaveWithDiagnostics(
        DEMO_OHLCV,
        DEMO_WAVE_ENGINE_OPTIONS
      );
      assert.equal(
        presentation.scoreDisclaimer,
        "RULE_CONFORMANCE_NOT_PROBABILITY"
      );
    });

    it("primary scenario confidence matches presentation primary focus", () => {
      const mtf = analyzeMultiTimeframe(DEMO_OHLCV, DEMO_OHLCV, undefined, {
        higherEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
        lowerEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
      });
      const report = buildWaveScenarios(mtf.higherTimeframe);
      const primary = report.scenarios.find((s) => s.role === "PRIMARY");
      if (mtf.higherTimeframe.presentation.primary && primary) {
        assert.equal(
          primary.confidence,
          mtf.higherTimeframe.presentation.primary.confidence
        );
      }
      assert.ok(
        report.scenarios.every((s) =>
          s.limitations.some((l) => l.includes("not probability"))
        )
      );
    });
  });

  describe("D — invalidation contract", () => {
    function mockPresentation(
      partial: Partial<WavePresentationState>
    ): WavePresentationState {
      return partial as WavePresentationState;
    }

    it("TRACK_SCOPE wins over FOCUS_LEG and WAVE_CANDIDATE", () => {
      const presentation = mockPresentation({
        primary: {
          structure: "IMPULSE",
          scenario: "SELECTED",
          wave: "3",
          status: "CONFIRMED",
          confidence: 60,
          startIndex: 4,
          endIndex: 6,
          invalidationPrice: 111,
          selectionReason: "test",
        },
        tracks: {
          selectedImpulse: {
            invalidation: {
              structure: "IMPULSE",
              scenario: "SELECTED",
              wave: "2",
              price: 100,
              reason: "WAVE2_BREAK",
            },
          },
          corrective: null,
          rivalImpulse: null,
        },
      });
      const wave: WaveCandidate = {
        label: "3",
        startIndex: 4,
        endIndex: 6,
        confidence: 60,
        status: "CONFIRMED",
        invalidationPrice: 112,
      };
      const inv = resolveScenarioInvalidation(presentation, presentation.primary!, wave);
      assert.equal(inv.source, "TRACK_SCOPE");
      assert.equal(inv.price, 100);
      assert.match(inv.rule, /Track-scoped/);
    });

    it("FOCUS_LEG used when track scope absent", () => {
      const focus = {
        structure: "IMPULSE" as const,
        scenario: "SELECTED" as const,
        wave: "3" as const,
        status: "CONFIRMED" as const,
        confidence: 60,
        startIndex: 4,
        endIndex: 6,
        invalidationPrice: 111,
        selectionReason: "test",
      };
      const presentation = mockPresentation({
        primary: focus,
        tracks: {
          selectedImpulse: { invalidation: null },
          corrective: null,
          rivalImpulse: null,
        },
      });
      const inv = resolveScenarioInvalidation(presentation, focus, null);
      assert.equal(inv.source, "FOCUS_LEG");
      assert.equal(inv.price, 111);
    });

    it("WAVE_CANDIDATE used when focus missing but wave has invalidationPrice", () => {
      const presentation = mockPresentation({
        primary: null,
        tracks: {
          selectedImpulse: { invalidation: null },
          corrective: null,
          rivalImpulse: null,
        },
      });
      const wave: WaveCandidate = {
        label: "2",
        startIndex: 2,
        endIndex: 4,
        confidence: 50,
        status: "INVALIDATED",
        invalidationPrice: 105,
      };
      const inv = resolveScenarioInvalidation(presentation, null, wave);
      assert.equal(inv.source, "WAVE_CANDIDATE");
      assert.equal(inv.price, 105);
    });

    it("NONE when no engine-provided invalidation exists", () => {
      const presentation = mockPresentation({
        primary: null,
        tracks: {
          selectedImpulse: { invalidation: null },
          corrective: null,
          rivalImpulse: null,
        },
      });
      const inv = resolveScenarioInvalidation(presentation, null, {
        label: "1",
        startIndex: 0,
        endIndex: 2,
        confidence: 40,
        status: "POTENTIAL",
      });
      assert.equal(inv.source, "NONE");
      assert.equal(inv.available, false);
    });
  });

  describe("E — MTF and hierarchy contract", () => {
    it("preserves higher/lower timeframe ids", () => {
      const mtf = analyzeMultiTimeframe(DEMO_OHLCV, DEMO_OHLCV, undefined, {
        higherEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
        lowerEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
      });
      assert.equal(mtf.higherTimeframe.timeframeId, "1H");
      assert.equal(mtf.lowerTimeframe.timeframeId, "15M");
    });

    it("MTF relationship kinds do not include confirmed parent/child labels", () => {
      const kinds = new Set([
        "ALIGNED",
        "NESTED_POSSIBLE",
        "DIVERGENT",
        "INSUFFICIENT_CONTEXT",
      ]);
      const mtf = analyzeMultiTimeframe(DEMO_OHLCV, DEMO_OHLCV, undefined, {
        higherEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
        lowerEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
      });
      assert.ok(kinds.has(mtf.relationship.kind));
    });

    it("hierarchy nesting kinds are candidate-only vocabulary", () => {
      const allowed = new Set([
        "NESTED_CANDIDATE",
        "POSSIBLE_NESTING",
        "OVERLAPPING_CONTEXT",
        "NO_RELATIONSHIP",
        "INSUFFICIENT_CONTEXT",
      ]);
      const mtf = analyzeMultiTimeframe(DEMO_OHLCV, DEMO_OHLCV, undefined, {
        higherEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
        lowerEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
      });
      const hierarchy = buildCandidateWaveHierarchy(mtf, DEMO_OHLCV, DEMO_OHLCV);
      for (const c of hierarchy.candidates) {
        assert.ok(allowed.has(c.relationship));
      }
    });

    it("TIME_DISJOINT prevents nesting even when price envelope is contained", () => {
      const mtf = analyzeMultiTimeframe(DEMO_OHLCV, DEMO_OHLCV, undefined, {
        higherEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
        lowerEngineOptions: DEMO_WAVE_ENGINE_OPTIONS,
      });
      const hierarchy = buildCandidateWaveHierarchy(mtf, DEMO_OHLCV, DEMO_OHLCV);
      for (const c of hierarchy.candidates) {
        if (c.timeRelation === "TIME_DISJOINT") {
          assert.equal(c.relationship, "NO_RELATIONSHIP");
        }
      }
    });

    it("diagnostics market trend matches analysis trend for same run", () => {
      const { analysis, diagnostics } = analyzeWaveWithDiagnostics(
        DEMO_OHLCV,
        DEMO_WAVE_ENGINE_OPTIONS
      );
      assert.equal(diagnostics.trendSource.marketTrend, analysis.trend);
      assert.equal(diagnostics.presentation.marketTrend, analysis.trend);
    });
  });

  describe("F — calibration and stability isolation", () => {
    it("DEFAULT_SWING_CONFIG unchanged after calibration run", () => {
      const before = { ...DEFAULT_SWING_CONFIG };
      runSwingCalibration(DEMO_OHLCV);
      assert.deepEqual(DEFAULT_SWING_CONFIG, before);
    });

    it("default 5/5 analysis unchanged when calibration uses other presets", () => {
      const baseline = analyzeWaveWithDiagnostics(DEMO_OHLCV);
      runSwingCalibration(DEMO_OHLCV);
      const after = analyzeWaveWithDiagnostics(DEMO_OHLCV);
      assert.deepEqual(waveSnapshot(baseline.analysis), waveSnapshot(after.analysis));
    });

    it("stability does not mutate calibration report inputs", () => {
      const calibration = runSwingCalibration(DEMO_OHLCV);
      const swingCountBefore = calibration.detailsByConfigId["5-5"].confirmedSwingCount;
      runWaveStability(DEMO_OHLCV);
      const calibrationAgain = runSwingCalibration(DEMO_OHLCV);
      assert.equal(
        calibrationAgain.detailsByConfigId["5-5"].confirmedSwingCount,
        swingCountBefore
      );
    });
  });

  describe("G — OHLCV provider contract (fixtures only)", () => {
    it("normalizes candle order oldest to newest", () => {
      const ordered = normalizeCandleOrder([
        { time: 3000, open: 1, high: 1, low: 1, close: 1, volume: 1 },
        { time: 1000, open: 1, high: 1, low: 1, close: 1, volume: 1 },
      ]);
      assert.ok(ordered[0].time < ordered[1].time);
    });

    it("filters out open (unclosed) klines before analysis consumption", () => {
      const rows = mapBinanceKlinesResponse([
        klineRow(1000, 1, 2, 0.5, 1.5, 10, 1999),
        klineRow(4000, 2, 3, 1.5, 2.5, 20, 50_000),
      ]);
      const closed = filterClosedKlines(rows, 5000);
      assert.equal(closed.length, 1);
      assert.equal(closed[0].time, 1000);
    });

    it("maps Binance OHLCV fields to numeric Candle", () => {
      const rows = mapBinanceKlinesResponse([
        klineRow(1000, 1, 2, 0.5, 1.5, 100, 1999),
      ]);
      const c = rows[0].candle;
      assert.equal(c.open, 1);
      assert.equal(c.high, 2);
      assert.equal(c.low, 0.5);
      assert.equal(c.close, 1.5);
      assert.equal(c.volume, 100);
      assert.equal(c.time, 1000);
    });
  });

  describe("H — trade setup layer contract", () => {
    it("trade catalog entries are TRADE_SETUP and structural remain non-trade", async () => {
      const setup = await import("../setup/setup-catalog");
      assert.equal(setup.listTradeSetupCatalogEntries().length, 2);
      assert.equal(setup.listStructuralContextCatalogEntries().length, 5);
      assert.ok(
        setup.listStructuralContextCatalogEntries().every((e) => !e.isTradeSetup)
      );
    });

    it("setup-detector module does not import wave engine pipeline", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/trade-setup-detector.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("buildWaveAnalysis"));
      assert.ok(!text.includes("runWaveScan"));
    });
  });

  describe("M — risk/reward model layer contract (14D.5)", () => {
    it("risk-reward-model module does not import wave engine, scanner, or producer models", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/risk-reward-model.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("binance"));
      assert.ok(!text.includes("evaluateEntryModel"));
      assert.ok(!text.includes("evaluateStopLossModel"));
      assert.ok(!text.includes("evaluateTargetModel"));
      assert.ok(!text.includes("buildEntryModelReport"));
    });

    it("risk-reward types exclude quality and probability vocabulary", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/risk-reward-model-types.ts");
      const text = fs.readFileSync(file, "utf8");
      for (const token of ["probability", "GOOD_RR", "positionSize", "leverage"]) {
        assert.ok(!text.includes(token), token);
      }
    });
  });

  describe("L — target model layer contract (14D.4)", () => {
    it("target-model module does not import wave engine, scanner, diagnostics, or providers", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/target-model.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("binance"));
      assert.ok(!text.includes("riskReward"));
      assert.ok(!text.includes("entry-model"));
      assert.ok(!text.includes("stop-loss-model"));
    });

    it("target-model types exclude order execution vocabulary", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/target-model-types.ts");
      const text = fs.readFileSync(file, "utf8");
      for (const token of ["takeProfitOrder", "MARKET", "LIMIT", "positionSize", "leverage"]) {
        assert.ok(!text.includes(token), token);
      }
    });
  });

  describe("K — stop-loss model layer contract (14D.3)", () => {
    it("stop-loss-model module does not import wave engine, scanner, diagnostics, or providers", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/stop-loss-model.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("binance"));
      assert.ok(!text.includes("takeProfit"));
      assert.ok(!text.includes("riskReward"));
    });

    it("stop-loss types exclude order execution vocabulary", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/stop-loss-model-types.ts");
      const text = fs.readFileSync(file, "utf8");
      for (const token of ["stopOrder", "MARKET", "LIMIT", "positionSize", "leverage"]) {
        assert.ok(!text.includes(token), token);
      }
    });
  });

  describe("J — entry model layer contract (14D.2)", () => {
    it("entry-model module does not import wave engine, scanner, diagnostics, or providers", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/entry-model.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("wave-diagnostics"));
      assert.ok(!text.includes("binance"));
    });

    it("entry-model types exclude SL/TP/RR and execution vocabulary", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/entry-model-types.ts");
      const text = fs.readFileSync(file, "utf8");
      for (const token of ["stopLoss", "takeProfit", "riskReward", "LONG", "SHORT", "BUY", "SELL"]) {
        assert.ok(!text.includes(token), token);
      }
    });
  });

  describe("I — entry plan layer contract (14D.1)", () => {
    it("entry-plan module does not import wave engine, scanner, or diagnostics pipeline", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/entry-plan.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("analyzeWaveWithDiagnostics"));
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("buildWaveScenarios"));
    });

    it("entry-plan types exclude execution prices and RR vocabulary", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/entry-plan-types.ts");
      const text = fs.readFileSync(file, "utf8");
      const forbidden = [
        "stopLoss",
        "stopPrice",
        "slPrice",
        "takeProfit",
        "entryPrice",
        "riskReward",
        "positionSize",
        "leverage",
        "LONG",
        "SHORT",
        "MARKET",
        "LIMIT",
      ];
      for (const token of forbidden) {
        assert.ok(!text.includes(token), `forbidden token ${token}`);
      }
    });

    it("only isTradeSetup CONFIRMED with closed bar yields eligible plan", () => {
      const structural: SetupCandidate = {
        schemaVersion: SETUP_SCHEMA_VERSION,
        id: "s",
        symbol: "X",
        timeframe: "1H",
        scenarioRef: {
          scenarioId: "sc",
          role: "PRIMARY" as const,
          structure: "IMPULSE" as const,
          waveLabel: "5" as const,
          scenarioStatus: "ACTIVE" as const,
        },
        setupTypeId: "impulse-wave-segment",
        setupTypeLabel: "seg",
        category: "STRUCTURAL_CONTEXT" as const,
        isTradeSetup: false,
        status: "CONFIRMED" as const,
        directionalBias: null,
        directionalBasis: null,
        trigger: { conditions: [], summary: "" },
        confirmation: { conditions: [], summary: "" },
        invalidation: { conditions: [], summary: "", usesScenarioInvalidation: false },
        referenceLevels: [],
        sourceScenario: {
          confidence: 1,
          startIndex: 0,
          endIndex: 1,
          startPrice: 1,
          endPrice: 2,
          evidence: [],
          limitations: [],
        },
        context: {},
        setupLimitations: [],
        evaluationNotes: [],
      };
      assert.equal(buildEntryPlanFromSetup({ setup: structural }).plan, null);
      const trade: SetupCandidate = {
        ...structural,
        isTradeSetup: true,
        category: "TRADE_SETUP",
        setupTypeId: "impulse-continuation",
      };
      assert.equal(
        buildEntryPlanFromSetup({
          setup: trade,
          evaluationBar: {
            evaluationBarIndex: 1,
            evaluationBarBoundaryEstablished: true,
            evaluationBarContractDetail: "test",
          },
        }).eligibility.reason,
        "ENTRY_PLAN_ELIGIBLE"
      );
    });
  });

  describe("AJ — prospective setup completion (14N-I)", () => {
    it("structural anchor identity; transition levels; no count weakening", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const anchor = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/structural-anchor-identity.ts"),
        "utf8"
      );
      const transition = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/structural-transition-semantics.ts"
        ),
        "utf8"
      );
      const replay = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/prospective-natural-pipeline-replay.ts"
        ),
        "utf8"
      );
      assert.ok(anchor.includes("mergeAnchorCandidatesByStructuralIdentity"));
      assert.ok(anchor.includes("structuralAnchorIdentityKey"));
      assert.ok(transition.includes("subsequentConfirmedSwingAfterIndex"));
      assert.ok(transition.includes("OPEN_MOVEMENT_ONLY"));
      assert.ok(replay.includes("discoverNaturalReplayMilestones"));
      assert.ok(!transition.includes("fibExtensionPrice"));
    });
  });

  describe("AN — MVP application integration (17)", () => {
    it("dashboard navigation only; shared alarms; dual-fire guard; no domain in dashboard", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const dash = fs.readFileSync(
        path.join(process.cwd(), "crypto-dashboard.html"),
        "utf8"
      );
      const scan = fs.readFileSync(
        path.join(process.cwd(), "wave-scanner.html"),
        "utf8"
      );
      const prod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/production-wave-scanner.ts"),
        "utf8"
      );
      assert.ok(dash.includes("./wave-scanner.html"));
      assert.ok(scan.includes("./crypto-dashboard.html"));
      assert.ok(dash.includes("crypto-dashboard-alarm-fire-v1"));
      assert.ok(dash.includes("alert.waveScanner"));
      assert.ok(!dash.includes("runProductionWaveScanner"));
      assert.ok(!prod.includes("crypto-dashboard"));
      assert.ok(scan.includes("scanner-source-banner"));
      assert.ok(!scan.includes('href="/wave-scanner'));
    });
  });

  describe("AM — wave scanner alarm integration (16)", () => {
    it("adapter only; no engine→alarm; user confirmation; snapshot provenance", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const engine = fs.readFileSync(
        path.join(process.cwd(), "src/wave/production-wave-scanner.ts"),
        "utf8"
      );
      const adapter = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-alarm-adapter.ts"),
        "utf8"
      );
      const html = fs.readFileSync(
        path.join(process.cwd(), "wave-scanner.html"),
        "utf8"
      );
      assert.ok(!engine.includes("crypto-dashboard-alarm"));
      assert.ok(adapter.includes("createWaveScannerAlarms"));
      assert.ok(adapter.includes("NO_REFERENCE_SELECTED"));
      assert.ok(adapter.includes("snapshotPrice"));
      assert.ok(html.includes("Seçili Alarmları Oluştur"));
      assert.ok(html.includes("Alarm Oluştur"));
      assert.ok(!adapter.includes("BUY"));
      assert.ok(!adapter.includes("SELL"));
    });
  });

  describe("AL — wave scanner presentation (15)", () => {
    it("UI consumes domain composition; no trade signals; dashboard decoupled", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const composition = fs.readFileSync(
        path.join(process.cwd(), "src/wave/production-wave-scanner.ts"),
        "utf8"
      );
      const presentation = fs.readFileSync(
        path.join(process.cwd(), "src/wave/wave-scanner-presentation.ts"),
        "utf8"
      );
      const page = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-page.ts"),
        "utf8"
      );
      const dashboard = fs.readFileSync(
        path.join(process.cwd(), "crypto-dashboard.html"),
        "utf8"
      );
      assert.ok(composition.includes("evaluateProspectiveReferenceBundle"));
      assert.ok(composition.includes("detectProspectiveSetupProduction"));
      assert.ok(presentation.includes("presentWaveScannerRow"));
      assert.ok(!page.includes("fibExtensionPrice"));
      assert.ok(!page.includes("resolveOpenStructuralLeg"));
      assert.ok(!dashboard.includes("wave-scanner-app"));
      assert.ok(presentation.includes("READY FOR EVALUATION"));
      assert.ok(!page.includes("BUY"));
    });
  });

  describe("AK — prospective completion and references (14N-J)", () => {
    it("candidate-scoped anchor; no global best-anchor; explicit target policy; READY != signal", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const leg = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/open-structural-leg.ts"),
        "utf8"
      );
      const prod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/prospective-setup-production.ts"),
        "utf8"
      );
      const phase = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/prospective-phase-semantics.ts"),
        "utf8"
      );
      const refs = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/prospective-reference-evaluation.ts"),
        "utf8"
      );
      const fib = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/fibonacci-projection-policy.ts"),
        "utf8"
      );
      assert.ok(leg.includes("CANDIDATE_SCOPED"));
      assert.ok(leg.includes("no global best-anchor"));
      assert.ok(!leg.includes("bestAnchor"));
      assert.ok(prod.includes("evaluateProspectivePhaseTruth"));
      assert.ok(phase.includes("productionConfirmed"));
      assert.ok(refs.includes("readyForFurtherEvaluation"));
      assert.ok(refs.includes("not a trade signal"));
      assert.ok(fib.includes("PRODUCTION_FIBONACCI_PROJECTION_POLICIES"));
      assert.ok(!prod.includes("fibExtensionPrice"));
    });
  });

  describe("AU — outcome replay browser integration (Phase B-7c)", () => {
    it("toggle default off; page render-only; no alarm/outcome coupling", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const app = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-app.ts"),
        "utf8"
      );
      const page = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-page.ts"),
        "utf8"
      );
      const html = fs.readFileSync(
        path.join(process.cwd(), "wave-scanner.html"),
        "utf8"
      );
      const alarm = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-alarm-monitor.ts"),
        "utf8"
      );
      assert.ok(app.includes("isOutcomeReplayEnabled"));
      assert.ok(app.includes("includeOutcomeReplay: isOutcomeReplayEnabled()"));
      assert.ok(page.includes("formatOutcomeReplayDetailsSection"));
      assert.ok(!page.includes("replayProspectiveSetupOutcome"));
      assert.ok(!page.includes("evaluateTradeEvaluation"));
      assert.ok(html.includes("outcome-replay-enabled"));
      assert.ok(!alarm.includes("outcomeReplay"));
      assert.ok(!alarm.includes("OutcomeReplay"));
    });
  });

  describe("AT — outcome replay enrichment opt-in (Phase B-7b)", () => {
    it("default off; enrichment not in presentation; independent of trade eval", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const prod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/production-wave-scanner.ts"),
        "utf8"
      );
      const presentation = fs.readFileSync(
        path.join(process.cwd(), "src/wave/wave-scanner-presentation.ts"),
        "utf8"
      );
      const enrich = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/prospective-setup-outcome-replay-enrichment.ts"
        ),
        "utf8"
      );
      const page = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-page.ts"),
        "utf8"
      );
      assert.ok(prod.includes("includeOutcomeReplay === true"));
      assert.ok(prod.includes("enrichProspectiveSetupOutcomeReplay"));
      assert.ok(!presentation.includes("replayProspectiveSetupOutcome"));
      assert.ok(!presentation.includes("enrichProspectiveSetupOutcomeReplay"));
      assert.ok(enrich.includes("buildProspectiveSetupOutcomeReplayInput"));
      assert.ok(enrich.includes("replayProspectiveSetupOutcome"));
      assert.ok(!enrich.includes("evaluateTradeEvaluation"));
      assert.ok(page.includes("formatOutcomeReplayDetailsSection"));
      assert.ok(!page.includes("enrichProspectiveSetupOutcomeReplay"));
      assert.ok(!page.includes("replayProspectiveSetupOutcome"));
    });
  });

  describe("AS — outcome replay input mapper (Phase B-7a)", () => {
    it("mapper maps only; no trade eval, replay, fetch, or ref math", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mapper = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/prospective-setup-outcome-replay-input.ts"
        ),
        "utf8"
      );
      assert.ok(mapper.includes("buildProspectiveSetupOutcomeReplayInput"));
      assert.ok(mapper.includes("resolveProspectiveStructuralInvalidation"));
      assert.ok(!mapper.includes("evaluateTradeEvaluation"));
      assert.ok(!mapper.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mapper.includes("fetch("));
      assert.ok(!mapper.includes("evaluateProspectiveReferenceBundle"));
      assert.ok(!mapper.includes("projectProspectiveOpenLeg"));
      assert.ok(!mapper.includes("alarm"));
      assert.ok(!mapper.includes("window"));
      assert.ok(!mapper.includes("document"));
    });
  });

  describe("CA — evaluator failure reason analysis (Phase B-12l)", () => {
    it("consumes frozen lifecycle only; no evaluator/backtest/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-evaluator-failure-reason-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEvaluatorFailureReasonAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("DB — market structure zigzag internal/external (MSL-2)", () => {
    it("zigzag module; no fetch/evaluator/scanner", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-zigzag.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureZigzagContext"));
      assert.ok(mod.includes("MARKET_STRUCTURE_INTERNAL_EXTERNAL_RULE_ID"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
    });
  });

  describe("DL — market structure advanced liquidity interaction (MSL-7E)", () => {
    it("advanced interaction + lifecycle; no fetch/evaluator/scanner/backtest/MSL-5/6/4 rebuild/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const advanced = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-liquidity-advanced-interaction.ts"
        ),
        "utf8"
      );
      const lifecycle = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-liquidity-lifecycle-derivation.ts"
        ),
        "utf8"
      );
      for (const mod of [advanced, lifecycle]) {
        assert.ok(mod.includes("MARKET_STRUCTURE_LIQUIDITY_ADVANCED_INTERACTION_RESEARCH_RULE_ID") || mod.includes("MARKET_STRUCTURE_LIQUIDITY_LIFECYCLE_DERIVATION_RULE_ID"));
        assert.ok(!mod.includes("detectSwings"));
        assert.ok(!mod.includes("fetchBinance"));
        assert.ok(!mod.includes("fetch("));
        assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
        assert.ok(!mod.includes("trade-evaluation"));
        assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
        assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
        assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
        assert.ok(!mod.includes("buildMarketStructureBreakContext"));
        assert.ok(!mod.includes("buildMarketStructureLiquidityInteractionContext"));
      }
      assert.ok(advanced.includes("buildMarketStructureLiquidityAdvancedInteractionContext"));
      assert.ok(lifecycle.includes("deriveMarketStructureLiquidityLifecycle"));
    });
  });

  describe("DV — native HTF parity research layer", () => {
    it("parity comparator isolated; no fetch/network/production/UI", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/native-htf-parity.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildNativeHtfParityReport"));
      assert.ok(mod.includes("deriveHtfCandlesFromLtf"));
      assert.ok(mod.includes("validateHistoricalOhlcvDataset"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("market-structure-ui"));
      assert.ok(!mod.includes("market-structure-chart-overlay"));
    });
  });

  describe("DU — market structure chart overlay (MSL-12)", () => {
    it("chart module uses projection only; forbidden MSL builders", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const chart = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-chart.ts"),
        "utf8"
      );
      const forbidden = [
        "detectSwings",
        "buildMarketStructureBreakContext",
        "buildMarketStructureLiquidityContext",
        "buildMarketStructureLiquidityInteractionContext",
        "buildMarketStructureMssContext",
        "buildMarketStructureMtfStructureAlignmentContext",
      ];
      for (const token of forbidden) {
        assert.ok(!chart.includes(token), `forbidden in chart: ${token}`);
      }
      assert.ok(chart.includes("market-structure-chart-overlay"));
    });
  });

  describe("DVN — 4H parity validation (MSL-29)", () => {
    it("research diagnostic only; no fetch/detectSwings/scanner/trade engine", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-4h-parity-validation.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructure4hParityValidationReport"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("production-wave-scanner"));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
    });
  });

  describe("DVO — extended history stability validation (MSL-30)", () => {
    it("research diagnostic only; no fetch/scanner/trade engine; does not change live BINANCE_LIMIT", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-extended-history-stability-validation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureExtendedHistoryStabilityValidationReport"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("production-wave-scanner"));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-app.ts"),
        "utf8"
      );
      assert.ok(ui.includes("BINANCE_LIMIT = 500"));
    });
  });

  describe("DVP — live history structure validation (MSL-31)", () => {
    it("research diagnostic only; H500/H750/H1000; no fetch/scanner/trade engine", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-live-history-structure-validation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureLiveHistoryStructureValidationReport"));
      assert.ok(mod.includes("historyMode"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("production-wave-scanner"));
      assert.ok(!mod.includes("trade-evaluation"));
    });
  });

  describe("DVQ — native 4H parity research (MSL-32)", () => {
    it("compose-only research; no fetch/scanner/trade engine; production stays derived", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-native-4h-parity-research.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureNative4hParityResearchReport"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("production-wave-scanner"));
      assert.ok(!mod.includes("trade-evaluation"));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-app.ts"),
        "utf8"
      );
      assert.ok(ui.includes("DERIVED_1H_4H"));
    });
  });

  describe("DWD — educational structure review readiness audit (MSL-45)", () => {
    it("browser readiness audit compose-only; no wave readiness rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-educational-readiness-audit.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildEducationalReadinessSymbolAudit"));
      assert.ok(mod.includes("STRUCTURE REVIEW COMPLETE"));
      assert.ok(!mod.includes("buildMarketStructureTradeDecisionReadinessContext"));
      assert.ok(!mod.includes("detectSwings"));
    });
  });

  describe("DWC — real market educational UI trial (MSL-44)", () => {
    it("browser trial compose-only; live fetch stays in tests/scripts", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-real-market-educational-trial.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildRealMarketEducationalTrialReport"));
      assert.ok(mod.includes("PRODUCTION_BINANCE_1H_LIMIT"));
      assert.ok(!mod.includes("BinanceFuturesOhlcvProvider"));
      assert.ok(!mod.includes("detectSwings"));
    });
  });

  describe("DWB — educational scenario clarity (MSL-43)", () => {
    it("browser scenario clarity compose-only; no wave scenario algorithm changes", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-educational-scenario-clarity.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildEducationalScenarioClarityModel"));
      assert.ok(mod.includes("buildEducationalScenarioReadingStepLines"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("DWA — educational chart reading audit (MSL-42)", () => {
    it("browser audit compose-only; no wave read-model rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-educational-chart-reading-audit.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildEducationalChartReadingAuditReport"));
      assert.ok(!mod.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("DVZ — chart marker density (MSL-41)", () => {
    it("browser display thinning only; projection/read-model untouched", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-chart-visual-hierarchy.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("thinRepresentativeStructureLabelMarkers"));
      assert.ok(mod.includes("keepLatestShSlStructureMarkers"));
      assert.ok(!mod.includes("buildMarketStructureChartOverlayProjection"));
      assert.ok(!mod.includes("detectSwings"));
    });
  });

  describe("DVY — chart visual hierarchy (MSL-40)", () => {
    it("browser presentation-only; no wave MSL rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-chart-visual-hierarchy.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("filterOverlayLevelsForStructurePresentation"));
      assert.ok(mod.includes("mapOverlayLevelsForChartTimeframe"));
      assert.ok(!mod.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      const chart = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-chart.ts"),
        "utf8"
      );
      assert.ok(chart.includes("filterOverlayLevelsForStructurePresentation"));
    });
  });

  describe("DVX — educational UI mode consolidation (MSL-39)", () => {
    it("browser-only master toggles; no wave MSL builders", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-educational-mode-consolidation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("resolveLegacyCheckboxPresetFromMasterModes"));
      assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurface"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      const html = fs.readFileSync(
        path.join(process.cwd(), "market-structure-ui.html"),
        "utf8"
      );
      assert.ok(html.includes("msl-ui-mode-structure"));
      assert.ok(html.includes("msl-ui-mode-reading"));
      const app = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-app.ts"),
        "utf8"
      );
      assert.ok(app.includes("bindEducationalUiMasterModes"));
    });
  });

  describe("DVW — trade decision readiness context (MSL-38)", () => {
    it("compose-only; no fetch/detectSwings/upstream rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-trade-decision-readiness-context.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureTradeDecisionReadinessContext"));
      assert.ok(mod.includes("structureReadableNotTradeReady"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("buildMarketStructureTradePlanningContext"));
    });
  });

  describe("DVV — educational user validation (MSL-37)", () => {
    it("real-world user audit compose-only; derived HTF; no fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-educational-user-validation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildEducationalUserValidationReport"));
      assert.ok(mod.includes("DERIVED FROM 1H"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("DVU — educational reading workflow (MSL-36)", () => {
    it("browser compose-only; no wave rebuild or fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-educational-reading-workflow.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildEducationalReadingWorkflowModel"));
      assert.ok(mod.includes("EDUCATIONAL_READING_DISCLAIMER"));
      assert.ok(!mod.includes("buildMarketStructureEducationalStructuralChartAnnotation"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("DVT — educational chart clarity (MSL-35)", () => {
    it("browser-only SH/SL chart augment; wave overlay builder untouched in module", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-educational-structural-level-overlay.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("augmentSwingLevelsForChartDisplay"));
      assert.ok(mod.includes("formatLocationBadgeText"));
      assert.ok(!mod.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("DVS — educational real-chart validation (MSL-34)", () => {
    it("audit compose-only; no fetch/detectSwings; production 500 derived HTF", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-educational-real-chart-validation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildEducationalRealChartValidationReport"));
      assert.ok(mod.includes("DERIVED_1H_4H"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("production-wave-scanner"));
    });
  });

  describe("DVR — educational MTF visualization (MSL-33)", () => {
    it("browser compose-only; no wave rebuild; derived HTF disclosure", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-educational-mtf-visualization.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildEducationalMtfVisualizationModel"));
      assert.ok(mod.includes("EDUCATIONAL_MTF_SEMANTIC_GUARDS"));
      assert.ok(!mod.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(mod.includes("DERIVED FROM 1H"));
      const html = fs.readFileSync(
        path.join(process.cwd(), "market-structure-ui.html"),
        "utf8"
      );
      assert.ok(html.includes("msl-edu-mtf-master"));
      const app = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-app.ts"),
        "utf8"
      );
      assert.ok(app.includes("renderEducationalMtfPanelHtml"));
    });
  });

  describe("DVM — educational Elliott/Fibonacci context (MSL-28)", () => {
    it("composes read-models only; no fetch/detectSwings/upstream builders", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-educational-elliott-fibonacci-context.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureEducationalElliottFibonacciContext"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("buildMarketStructureEducationalOhlcvWindow"));
      assert.ok(!mod.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
      const ui = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-educational-elliott-fibonacci-context.ts"
        ),
        "utf8"
      );
      assert.ok(!ui.includes("buildMarketStructureEducationalElliottFibonacciContext"));
    });
  });

  describe("DVL — educational structural level overlay (MSL-27)", () => {
    it("composes read-models only; no fetch/detectSwings/upstream builders", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-educational-structural-level-overlay.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("buildMarketStructureEducationalOhlcvWindow"));
      assert.ok(!mod.includes("buildMarketStructureEducationalStructuralChartAnnotation"));
      const ui = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/browser/market-structure-ui-educational-structural-level-overlay.ts"
        ),
        "utf8"
      );
      assert.ok(!ui.includes("buildMarketStructureEducationalStructuralLevelOverlay"));
    });
  });

  describe("DVK — educational structural chart annotation (MSL-26)", () => {
    it("composes read-models only; no fetch/detectSwings/upstream builders", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-educational-structural-chart-annotation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureEducationalStructuralChartAnnotation"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("buildMarketStructureEducationalOhlcvWindow"));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-educational-structural-chart-annotation.ts"),
        "utf8"
      );
      assert.ok(!ui.includes("buildMarketStructureEducationalStructuralChartAnnotation"));
    });
  });

  describe("DVJ — educational OHLCV window (MSL-25)", () => {
    it("slices closed 1H candles only; no fetch/detectSwings/MSL rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-educational-ohlcv-window.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureEducationalOhlcvWindow"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      const edu = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-education-presenter.ts"),
        "utf8"
      );
      assert.ok(edu.includes("buildMarketStructureEducationalOhlcvWindow"));
      assert.ok(!edu.includes("fetchBinanceFuturesKlines"));
    });
  });

  describe("DVI — structural notification context (MSL-24)", () => {
    it("composes MSL-23 read-model; no rebuild/fetch/scanner/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-structural-notification-context.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureStructuralNotificationContext"));
      assert.ok(!mod.includes("buildMarketStructureStructuralAlertCandidateContext"));
      assert.ok(!mod.includes("buildMarketStructureStructuralReviewContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-structural-notification-context.ts"),
        "utf8"
      );
      assert.ok(ui.includes("presentStructuralNotificationContextPanel"));
      assert.ok(!ui.includes("buildMarketStructureStructuralNotificationContext"));
      assert.ok(!ui.includes("TELEGRAM_BOT_TOKEN"));
    });
  });

  describe("DVH — structural alert candidate context (MSL-23)", () => {
    it("composes MSL-16–22 read-models; no rebuild/fetch/scanner/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-structural-alert-candidate-context.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureStructuralAlertCandidateContext"));
      assert.ok(!mod.includes("buildMarketStructureStructuralReviewContext"));
      assert.ok(!mod.includes("buildMarketStructureDecisionContext"));
      assert.ok(!mod.includes("buildMarketStructureTradePlanningContext"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-structural-alert-candidate-context.ts"),
        "utf8"
      );
      assert.ok(ui.includes("presentStructuralAlertCandidateContextPanel"));
      assert.ok(!ui.includes("buildMarketStructureStructuralAlertCandidateContext"));
    });
  });

  describe("DVG — structural review context (MSL-22)", () => {
    it("composes MSL-16–21 read-models; no rebuild/fetch/scanner/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-structural-review-context.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureStructuralReviewContext"));
      assert.ok(!mod.includes("buildMarketStructureDecisionContext"));
      assert.ok(!mod.includes("buildMarketStructureContextTransition"));
      assert.ok(!mod.includes("buildMarketStructureTradePlanningContext"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("buildMarketStructureMarketLocationContext"));
      assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-structural-review-context.ts"),
        "utf8"
      );
      assert.ok(ui.includes("presentStructuralReviewContextPanel"));
      assert.ok(!ui.includes("buildMarketStructureStructuralReviewContext"));
    });
  });

  describe("DVF — trade planning context (MSL-21)", () => {
    it("composes MSL-19/20 read-models; no rebuild/fetch/scanner/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-trade-planning-context.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureTradePlanningContext"));
      assert.ok(!mod.includes("buildMarketStructureDecisionContext"));
      assert.ok(!mod.includes("buildMarketStructureContextTransition"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-trade-planning-context.ts"),
        "utf8"
      );
      assert.ok(ui.includes("presentTradePlanningContextPanel"));
      assert.ok(!ui.includes("buildMarketStructureTradePlanningContext"));
    });
  });

  describe("DVE — structural context transition (MSL-20)", () => {
    it("composes decision/timeline read-models; no rebuild/fetch/scanner/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-context-transition.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureContextTransition"));
      assert.ok(!mod.includes("buildMarketStructureDecisionContext"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("buildMarketStructureMarketLocationContext"));
      assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-context-transition.ts"),
        "utf8"
      );
      assert.ok(ui.includes("presentContextTransitionPanel"));
      assert.ok(!ui.includes("buildMarketStructureContextTransition"));
    });
  });

  describe("DVD — structure decision context (MSL-19)", () => {
    it("composes MSL-16/17B/18 read-models; no rebuild/fetch/scanner/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-decision-context.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureDecisionContext"));
      assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("buildMarketStructureMarketLocationContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("trade-evaluation"));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-decision-context.ts"),
        "utf8"
      );
      assert.ok(ui.includes("presentDecisionContextPanel"));
      assert.ok(!ui.includes("buildMarketStructureDecisionContext"));
      assert.ok(!ui.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    });
  });

  describe("DVC — market location (MSL-18)", () => {
    it("read-model on MSL-16 + 9F; no rebuild/fetch/scanner/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-market-location.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureMarketLocationContext"));
      assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("trade-evaluation"));
    });
  });

  describe("DVB — scenario timeline (MSL-17B)", () => {
    it("read-model on MSL-16 projection; no 9F rebuild/fetch/scanner", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-scenario-timeline.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildScenarioTimelineReadModel"));
      assert.ok(mod.includes("projectScenarioTimelineSnapshot"));
      assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("trade-evaluation"));
      const ui = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-scenario-timeline.ts"),
        "utf8"
      );
      assert.ok(ui.includes("presentScenarioTimelinePanel"));
      assert.ok(!ui.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!ui.includes("detectSwings"));
    });
  });

  describe("DV — scenario monitoring (MSL-17A)", () => {
    it("pure diff on MSL-16 read-model; no 9F/MSL-16 rebuild in monitoring module", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-scenario-monitoring.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildScenarioMonitoringTimelineFromSnapshots"));
      assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("trade-evaluation"));
      const batch = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/msl-scenario-monitoring/msl-scenario-monitoring-research-batch.ts"
        ),
        "utf8"
      );
      assert.ok(batch.includes("buildMslScenarioMonitoringResearchBatch"));
      assert.ok(batch.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!batch.includes("fetch("));
      assert.ok(!batch.includes("trade-evaluation"));
    });
  });

  describe("DU — scenario interpretation (MSL-16)", () => {
    it("read-model on 9F only; no fetch/scanner/evaluator/9A–9E rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-scenario-interpretation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!mod.includes("buildMarketStructureMtfStructureAlignmentContext"));
      assert.ok(!mod.includes("buildMarketStructureMtfLiquidityAlignmentContext"));
      assert.ok(!mod.includes("buildMarketStructureMtfEventOrderingContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("trade-evaluation"));
      const presenter = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-presenter.ts"),
        "utf8"
      );
      assert.ok(presenter.includes("buildMarketStructureScenarioInterpretationContext"));
      assert.ok(!presenter.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    });
  });

  describe("DT — market structure research UI (MSL-11)", () => {
    it("browser UI consumes 9F only; no MSL rebuild in presenter/page", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const app = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-app.ts"),
        "utf8"
      );
      const presenter = fs.readFileSync(
        path.join(process.cwd(), "src/browser/market-structure-ui-presenter.ts"),
        "utf8"
      );
      assert.ok(app.includes("buildMarketStructureDescriptiveConfluenceSurfaceWithChartSource"));
      assert.ok(!presenter.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
      assert.ok(!presenter.includes("detectSwings"));
      assert.ok(!app.includes("runProductionWaveScanner"));
      assert.ok(!app.includes("trade-evaluation"));
    });
  });

  describe("EB — MSL historical research measurement audit (MSL-14)", () => {
    it("audit consumes Phase D + frozen datasets; no fetch/scanner/evaluator/MSL rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const root = path.join(process.cwd(), "src/wave/msl-historical-evidence");
      const audit = fs.readFileSync(
        path.join(root, "msl-historical-research-audit-run.ts"),
        "utf8"
      );
      assert.ok(audit.includes("buildMslHistoricalResearchBatchReport"));
      assert.ok(audit.includes("buildMslHistoricalResearchMeasurementAuditReport"));
      assert.ok(!audit.includes("fetch("));
      assert.ok(!audit.includes("trade-evaluation"));
      assert.ok(!audit.includes("production-wave-scanner"));
      assert.ok(!audit.includes("historical-backtest"));
      assert.ok(!/detectSwings\s*\(/.test(audit));
    });
  });

  describe("EA — MSL historical research pipeline (MSL-13 Phase D)", () => {
    it("batch/export only; Phase A/B/C + frozen datasets; no fetch/scanner/evaluator/MSL rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const root = path.join(process.cwd(), "src/wave/msl-historical-evidence");
      const batch = fs.readFileSync(
        path.join(root, "msl-historical-research-pipeline-batch.ts"),
        "utf8"
      );
      assert.ok(batch.includes("buildMslHistoricalEvidenceAtEvaluation"));
      assert.ok(batch.includes("buildMslHistoricalCohortAnalyticsReport"));
      assert.ok(!batch.includes("fetch("));
      assert.ok(!batch.includes("trade-evaluation"));
      assert.ok(!batch.includes("production-wave-scanner"));
      assert.ok(!batch.includes("historical-backtest"));
      assert.ok(!/detectSwings\s*\(/.test(batch));
      assert.ok(!batch.includes("buildMarketStructureSnapshotAtBar"));
    });
  });

  describe("DZ — MSL historical cohort analytics (MSL-13 Phase C)", () => {
    it("read-model on Phase B records; stats only; no fetch/scanner/evaluator/MSL rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const root = path.join(process.cwd(), "src/wave/msl-historical-evidence");
      const mod = fs.readFileSync(
        path.join(root, "msl-historical-cohort-analytics.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMslHistoricalCohortAnalyticsReport"));
      assert.ok(mod.includes("MslHistoricalEvidenceRecordV1"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("production-wave-scanner"));
      assert.ok(!mod.includes("historical-backtest"));
      assert.ok(!/detectSwings\s*\(/.test(mod));
      assert.ok(!mod.includes("buildMarketStructureSnapshotAtBar"));
    });
  });

  describe("DY — MSL historical evidence Phase B (MSL-13)", () => {
    it("consumes MSL-6/7E/7C/7D + snapshot; no fetch/scanner/evaluator/detectSwings rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const root = path.join(process.cwd(), "src/wave/msl-historical-evidence");
      const phaseB = fs.readFileSync(path.join(root, "msl-historical-evidence-phase-b.ts"), "utf8");
      assert.ok(phaseB.includes("buildMarketStructureLiquidityInteractionContext"));
      assert.ok(phaseB.includes("buildMarketStructureLiquidityAdvancedInteractionContext"));
      assert.ok(phaseB.includes("buildMarketStructureLiquidityStructureAssociationContext"));
      assert.ok(phaseB.includes("buildMarketStructureCrossTfLiquidityInteractionContext"));
      assert.ok(phaseB.includes("buildMarketStructureSnapshotAtBar"));
      assert.ok(!phaseB.includes("fetch("));
      assert.ok(!phaseB.includes("trade-evaluation"));
      assert.ok(!phaseB.includes("production-wave-scanner"));
      assert.ok(!phaseB.includes("historical-backtest"));
      assert.ok(!/detectSwings\s*\(/.test(phaseB));
    });
  });

  describe("DX — MSL historical evidence (MSL-13 Phase A)", () => {
    it("research-only; snapshot read + frozen loader; no fetch/evaluator/scanner/backtest/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const root = path.join(process.cwd(), "src/wave/msl-historical-evidence");
      for (const file of [
        "msl-historical-evidence-batch.ts",
        "msl-historical-evidence-strict.ts",
        "msl-historical-evidence-price.ts",
        "msl-historical-evidence-forbidden.ts",
        "msl-historical-evidence-phase-b.ts",
        "msl-historical-evidence-cohort.ts",
      ]) {
        const mod = fs.readFileSync(path.join(root, file), "utf8");
        assert.ok(!mod.includes("fetch("));
        assert.ok(!mod.includes("trade-evaluation"));
        assert.ok(!mod.includes("production-wave-scanner"));
        assert.ok(!mod.includes("historical-backtest"));
        assert.ok(!mod.includes("runProductionWaveScanner"));
        assert.ok(!/detectSwings\s*\(/.test(mod));
      }
      const strict = fs.readFileSync(
        path.join(root, "msl-historical-evidence-strict.ts"),
        "utf8"
      );
      assert.ok(strict.includes("buildMarketStructureSnapshotAtBar"));
      assert.ok(strict.includes("buildMarketStructureMssContext"));
      assert.ok(!strict.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext"));
    });
  });

  describe("DW — presentation taxonomy (MSL-10 WP2)", () => {
    it("taxonomy module is pure; no fetch/evaluator/scanner/7B semantic change", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-presentation-taxonomy.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildPresentationTaxonomy"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("deriveHtfCandlesFromLtf"));
      assert.ok(!mod.includes("volume +="));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("production-wave-scanner"));
    });
  });

  describe("DS — descriptive confluence surface (MSL-9F)", () => {
    it("integrated surface; snapshot + child contexts; no fetch/evaluator/scanner/direct detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-descriptive-confluence-surface.ts"
        ),
        "utf8"
      );
      assert.ok(
        mod.includes("buildMarketStructureDescriptiveConfluenceSurfaceContext")
      );
      assert.ok(
        mod.includes("MARKET_STRUCTURE_DESCRIPTIVE_CONFLUENCE_SURFACE_RESEARCH_RULE_ID")
      );
      assert.ok(mod.includes("buildMarketStructureSnapshotAtBar"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("production-wave-scanner"));
    });
  });

  describe("DR — MTF MSS / structure association (MSL-9E)", () => {
    it("MTF MSS association; consumes MSL-9C only; no fetch/evaluator/9D/MSS rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-mtf-mss-association.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureMtfMssAssociationContext"));
      assert.ok(mod.includes("MARKET_STRUCTURE_MTF_MSS_ASSOCIATION_RESEARCH_RULE_ID"));
      assert.ok(mod.includes("buildMarketStructureMtfEventOrderingContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildMarketStructureMssContext"));
      assert.ok(!mod.includes("buildMarketStructureBreakContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityInteractionContext"));
      assert.ok(
        !mod.includes("buildMarketStructureHtfLiquidityLtfStructureAssociationContext")
      );
      assert.ok(
        !mod.includes("buildMarketStructureLiquidityStructureAssociationContext")
      );
      assert.ok(!mod.includes("resolveHtfToLtfOrderingRelation("));
      assert.ok(!mod.includes("buildMarketStructureMtfStructureAlignmentContext"));
      assert.ok(!mod.includes("buildMarketStructureMtfLiquidityAlignmentContext"));
    });
  });

  describe("DQ — HTF liquidity → LTF structure association (MSL-9D)", () => {
    it("cross-TF association; consumes MSL-9C only; no fetch/evaluator/scanner/7D/leg rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-htf-liquidity-ltf-structure-association.ts"
        ),
        "utf8"
      );
      assert.ok(
        mod.includes("buildMarketStructureHtfLiquidityLtfStructureAssociationContext")
      );
      assert.ok(
        mod.includes(
          "MARKET_STRUCTURE_HTF_LIQUIDITY_LTF_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID"
        )
      );
      assert.ok(mod.includes("buildMarketStructureMtfEventOrderingContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(
        !mod.includes("buildMarketStructureLiquidityStructureAssociationContext")
      );
      assert.ok(!mod.includes("buildMarketStructureBreakContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityInteractionContext"));
      assert.ok(
        !mod.includes("buildMarketStructureLiquidityAdvancedInteractionContext")
      );
      assert.ok(
        !mod.includes("buildMarketStructureCrossTfLiquidityInteractionContext")
      );
      assert.ok(!mod.includes("buildMarketStructureMssContext"));
      assert.ok(!mod.includes("resolveHtfToLtfOrderingRelation("));
      assert.ok(!mod.includes("buildMarketStructureMtfStructureAlignmentContext"));
      assert.ok(!mod.includes("buildMarketStructureMtfLiquidityAlignmentContext"));
    });
  });

  describe("DP — market structure MTF event ordering (MSL-9C)", () => {
    it("MTF event ordering; consumes MSL-7A + event contexts; no fetch/evaluator/scanner/7D/MSL-5-only rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-mtf-event-ordering.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureMtfEventOrderingContext"));
      assert.ok(
        mod.includes("MARKET_STRUCTURE_MTF_EVENT_ORDERING_RESEARCH_RULE_ID")
      );
      assert.ok(mod.includes("buildMarketStructureMtfAlignmentContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
      assert.ok(
        !mod.includes("buildMarketStructureLiquidityStructureAssociationContext")
      );
      assert.ok(!mod.includes("buildMarketStructureMtfStructureAlignmentContext"));
      assert.ok(!mod.includes("buildMarketStructureMtfLiquidityAlignmentContext"));
    });
  });

  describe("DO — market structure MTF liquidity alignment (MSL-9B)", () => {
    it("MTF liquidity alignment; consumes MSL-7A only; no fetch/evaluator/scanner/backtest/liquidity rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-mtf-liquidity-alignment.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureMtfLiquidityAlignmentContext"));
      assert.ok(
        mod.includes("MARKET_STRUCTURE_MTF_LIQUIDITY_ALIGNMENT_RESEARCH_RULE_ID")
      );
      assert.ok(mod.includes("buildMarketStructureMtfAlignmentContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityInteractionContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityAdvancedInteractionContext"));
      assert.ok(!mod.includes("buildMarketStructureCrossTfLiquidityInteractionContext"));
      assert.ok(!mod.includes("buildMarketStructureMssContext"));
    });
  });

  describe("DN — market structure MTF structure alignment (MSL-9A)", () => {
    it("MTF structure alignment; consumes MSL-7A only; no fetch/evaluator/scanner/backtest/rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-mtf-structure-alignment.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureMtfStructureAlignmentContext"));
      assert.ok(
        mod.includes("MARKET_STRUCTURE_MTF_STRUCTURE_ALIGNMENT_RESEARCH_RULE_ID")
      );
      assert.ok(mod.includes("buildMarketStructureMtfAlignmentContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildMarketStructureBreakContext"));
      assert.ok(!mod.includes("buildMarketStructureMssContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
    });
  });

  describe("DM — market structure MSS research layer (MSL-8)", () => {
    it("MSS context; no fetch/evaluator/scanner/backtest/detectSwings/MSL-4 rebuild", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-mss.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureMssContext"));
      assert.ok(mod.includes("MARKET_STRUCTURE_MSS_RESEARCH_RULE_ID"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildMarketStructureBreakContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
      assert.ok(!mod.includes("classifyEvents"));
    });
  });

  describe("DK — market structure liquidity–structure association (MSL-7D)", () => {
    it("association context; no fetch/evaluator/scanner/backtest/MSL-5/6 rebuild/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-liquidity-structure-association.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureLiquidityStructureAssociationContext"));
      assert.ok(
        mod.includes("MARKET_STRUCTURE_LIQUIDITY_STRUCTURE_ASSOCIATION_RESEARCH_RULE_ID")
      );
      assert.ok(mod.includes("buildMarketStructureLiquidityInteractionContext"));
      assert.ok(mod.includes("buildMarketStructureBreakContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
      assert.ok(!mod.includes("classifyEvents"));
    });
  });

  describe("DJ — market structure cross-TF liquidity interaction (MSL-7C)", () => {
    it("cross-TF liquidity interaction; no fetch/evaluator/scanner/backtest/MSL-5/6 rebuild/detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-cross-tf-liquidity-interaction.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureCrossTfLiquidityInteractionContext"));
      assert.ok(
        mod.includes("MARKET_STRUCTURE_CROSS_TF_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID")
      );
      assert.ok(mod.includes("buildMarketStructureMtfAlignmentContext"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityInteractionContext"));
    });
  });

  describe("DI — market structure HTF derivation research layer (MSL-7B)", () => {
    it("HTF derivation; no fetch/evaluator/scanner/backtest/wave MTF/MSL-5/6/direct detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-htf-derivation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("deriveHtfCandlesFromLtf"));
      assert.ok(mod.includes("MARKET_STRUCTURE_HTF_DERIVATION_RESEARCH_RULE_ID"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("analyzeMultiTimeframe"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityInteractionContext"));
    });
  });

  describe("DH — market structure MTF alignment research layer (MSL-7A)", () => {
    it("MTF alignment; no fetch/evaluator/scanner/backtest/wave MTF/direct detectSwings", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-mtf-alignment.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureMtfAlignmentContext"));
      assert.ok(mod.includes("MARKET_STRUCTURE_MTF_ALIGNMENT_RESEARCH_RULE_ID"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("analyzeMultiTimeframe"));
    });
  });

  describe("DF — market structure liquidity interaction research layer (MSL-6)", () => {
    it("liquidity interaction context; no fetch/evaluator/scanner/backtest/OHLC rebuild/break", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/market-structure/market-structure-liquidity-interaction.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureLiquidityInteractionContext"));
      assert.ok(mod.includes("MARKET_STRUCTURE_LIQUIDITY_INTERACTION_RESEARCH_RULE_ID"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildMarketStructureBreakContext"));
      assert.ok(!mod.includes("buildMarketStructureLiquidityContext"));
      assert.ok(!mod.includes("snapshot.break"));
    });
  });

  describe("DE — market structure liquidity research layer (MSL-5)", () => {
    it("liquidity context; no fetch/evaluator/scanner/backtest/OHLC/break", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-liquidity.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureLiquidityContext"));
      assert.ok(mod.includes("MARKET_STRUCTURE_LIQUIDITY_RESEARCH_RULE_ID"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildMarketStructureBreakContext"));
      assert.ok(!mod.includes("snapshot.break"));
    });
  });

  describe("DD — market structure break research layer (MSL-4)", () => {
    it("break context; no fetch/evaluator/scanner/backtest", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-break.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureBreakContext"));
      assert.ok(mod.includes("MARKET_STRUCTURE_BREAK_RESEARCH_RULE_ID"));
      assert.ok(!mod.includes("detectSwings"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
    });
  });

  describe("DC — market structure protected research layer (MSL-3)", () => {
    it("protected context; no fetch/evaluator/scanner/backtest", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-protected.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureProtectedContext"));
      assert.ok(mod.includes("MARKET_STRUCTURE_PROTECTED_LEVEL_RESEARCH_V1"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
    });
  });

  describe("DA — market structure snapshot foundation (MSL-1)", () => {
    it("slice-first snapshot; no fetch/evaluator/scanner", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/market-structure/market-structure-snapshot.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildMarketStructureSnapshotAtBar"));
      assert.ok(mod.includes("candles.slice(0, evaluationBarIndex + 1)"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("trade-evaluation"));
    });
  });

  describe("CZ — phase B multisymbol frozen evidence stack (Phase B-23)", () => {
    it("orchestrates frozen backtest/reports; no fetch/evaluator/scanner", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-phase-b-frozen-evidence-stack.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalPhaseBMultisymbolFrozenEvidenceStacks"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
    });
  });

  describe("CY — research frozen dataset freeze helper (Phase B-22)", () => {
    it("freeze helper has no fetch; historical-frozen-ohlcv-dataset has no fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const freezeMod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-frozen-ohlcv-dataset-freeze.ts"),
        "utf8"
      );
      assert.ok(freezeMod.includes("freezeHistoricalOhlcvDataset"));
      assert.ok(!freezeMod.includes("fetchBinance"));
      assert.ok(!freezeMod.includes("fetch("));
      const loaderMod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-frozen-ohlcv-dataset.ts"),
        "utf8"
      );
      assert.ok(!loaderMod.includes("fetchBinance"));
      assert.ok(!loaderMod.includes("fetch("));
    });
  });

  describe("CX — phase B multi-symbol regime validation (Phase B-21)", () => {
    it("consumes frozen scope reports only; no evaluator/backtest/rebuild/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-phase-b-multi-symbol-regime-validation.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalPhaseBMultiSymbolRegimeValidation"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("from \"./setup/trade-evaluation\""));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildHistoricalPhaseBIntegratedEvidenceAudit"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
    });
  });

  describe("CW — phase B integrated evidence audit (Phase B-20)", () => {
    it("consumes frozen phase reports only; no evaluator/backtest/rebuild/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-phase-b-integrated-evidence-audit.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalPhaseBIntegratedEvidenceAudit"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("from \"./setup/trade-evaluation\""));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildHistoricalDelayedEntryResearch"));
      assert.ok(!mod.includes("buildHistoricalDelayedEntryDecisionAudit"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
    });
  });

  describe("CV — historical delayed entry decision audit (Phase B-19)", () => {
    it("consumes B-18 frozen reports; no evaluator/backtest/B-18 rebuild/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-delayed-entry-decision-audit.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalDelayedEntryDecisionAudit"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("from \"./setup/trade-evaluation\""));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildHistoricalDelayedEntryResearch"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("CU — historical delayed entry research (Phase B-18)", () => {
    it("consumes frozen lifecycle/B-12w candles; no evaluator/backtest/rebuild/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-delayed-entry-research.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalDelayedEntryResearch"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("from \"./setup/trade-evaluation\""));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("buildHistoricalAlternativeTargetReachabilityReplay"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("CT — entry context signal independence audit (Phase B-17)", () => {
    it("consumes B-14/B-16 frozen reports; no evaluator/backtest/rebuild/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-entry-context-signal-independence-audit.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEntryContextSignalIndependenceAudit"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("from \"./setup/trade-evaluation\""));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildHistoricalEntryContextFutureMoveAnalysis"));
      assert.ok(!mod.includes("buildHistoricalEntryContextCombinationFutureMoveAnalysis"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("CS — entry context combination future move (Phase B-16)", () => {
    it("consumes B-14 frozen reports; no evaluator/backtest/B-14 rebuild/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-entry-context-combination-future-move-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEntryContextCombinationFutureMoveAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("from \"./setup/trade-evaluation\""));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildHistoricalEntryContextFutureMoveAnalysis"));
      assert.ok(!mod.includes("measurePostEntryHorizonExcursion"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("CR — entry context future move predictiveness (Phase B-15)", () => {
    it("consumes frozen B-14 report; no evaluator/backtest/rebuild/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-entry-context-future-move-predictiveness-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEntryContextFutureMovePredictivenessAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("buildHistoricalEntryContextFutureMoveAnalysis"));
      assert.ok(!mod.includes("measurePostEntryHorizonExcursion"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
    });
  });

  describe("CQ — entry context future move analysis (Phase B-14)", () => {
    it("consumes frozen reports; no evaluator/backtest/lifecycle build/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-entry-context-future-move-analysis.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEntryContextFutureMoveAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("buildHistoricalDisplacementEqualityTargetMechanicsAnalysis"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
    });
  });

  describe("CP — entry context target research (Phase B-13)", () => {
    it("consumes frozen reports; no evaluator/backtest/lifecycle build/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-entry-context-target-research.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEntryContextTargetResearch"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("buildHistoricalAlternativeTargetReachabilityReplay"));
      assert.ok(!mod.includes("computeTheoreticalTradeRMultiple"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
    });
  });

  describe("CO — target distance reachability cost balance (Phase B-12z)", () => {
    it("consumes frozen reports; no evaluator/backtest/lifecycle build/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-target-distance-reachability-cost-balance-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalTargetDistanceReachabilityCostBalanceAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("computeTheoreticalTradeRMultiple"));
      assert.ok(!mod.includes("aggregateIndependentTradeRMultipleStatistics"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
    });
  });

  describe("CN — target distance structural context (Phase B-12y)", () => {
    it("consumes frozen reports; no evaluator/backtest/lifecycle build/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-target-distance-structural-context-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalTargetDistanceStructuralContextAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("computeTheoreticalTradeRMultiple"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
    });
  });

  describe("CM — cost-aware counterfactual analysis (Phase B-12x)", () => {
    it("consumes frozen reports; no evaluator/backtest/lifecycle build/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-cost-aware-counterfactual-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalCostAwareCounterfactualAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("computeTheoreticalTradeRMultiple"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
    });
  });

  describe("CL — alternative target reachability replay (Phase B-12w)", () => {
    it("isolated OHLC replay; no production path/backtest/evaluator", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-alternative-target-reachability-replay.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalAlternativeTargetReachabilityReplay"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("fetch("));
    });
  });

  describe("CK — alternative target model counterfactual (Phase B-12v)", () => {
    it("counterfactual analysis only; no evaluator/path/backtest/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-alternative-target-model-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalAlternativeTargetModelAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
    });
  });

  describe("CJ — structural extreme vs displacement target (Phase B-12u)", () => {
    it("consumes frozen reports; no evaluator/path/backtest/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-structural-extreme-vs-displacement-target-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(
        mod.includes("buildHistoricalStructuralExtremeVsDisplacementTargetAnalysis")
      );
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
    });
  });

  describe("CI — displacement equality target mechanics (Phase B-12t)", () => {
    it("consumes frozen reports; no evaluator/path/backtest/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-displacement-equality-target-mechanics-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(
        mod.includes("buildHistoricalDisplacementEqualityTargetMechanicsAnalysis")
      );
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("auditIndependentTradeTheoreticalREligibility"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
    });
  });

  describe("CH — target provenance & structural distance (Phase B-12s)", () => {
    it("consumes frozen reports; no evaluator/path/backtest/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-target-provenance-structural-distance-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalTargetProvenanceStructuralDistanceAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("auditIndependentTradeTheoreticalREligibility"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
    });
  });

  describe("CG — entry price-move quality research (Phase B-12r)", () => {
    it("consumes frozen reports only; no evaluator/path/backtest/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-entry-price-move-quality-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEntryPriceMoveQualityAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runFrozenHistoricalBacktest"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("auditIndependentTradeTheoreticalREligibility"));
      assert.ok(!mod.includes("buildHistoricalEvaluatorRrThresholdTheoreticalRAnalysis"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("CF — historical dataset freeze (Phase B-12q)", () => {
    it("frozen loader + runner; no network/evaluator/path duplicate/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const dataset = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-frozen-ohlcv-dataset.ts"),
        "utf8"
      );
      const runner = fs.readFileSync(
        path.join(process.cwd(), "src/wave/frozen-historical-backtest.ts"),
        "utf8"
      );
      const hashMod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-frozen-ohlcv-dataset-hash.ts"),
        "utf8"
      );
      assert.ok(dataset.includes("validateHistoricalOhlcvDataset"));
      assert.ok(dataset.includes("assertHistoricalOhlcvDatasetValid"));
      assert.ok(hashMod.includes("computeHistoricalFrozenOhlcvDatasetChecksum"));
      assert.ok(runner.includes("runRealHistoricalBacktest"));
      assert.ok(runner.includes("runFrozenHistoricalBacktest"));
      assert.ok(!dataset.includes("fetch("));
      assert.ok(!runner.includes("fetch("));
      assert.ok(!dataset.includes("fetchBinance"));
      assert.ok(!runner.includes("fetchBinance"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(dataset));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(runner));
      assert.ok(!dataset.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!runner.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!dataset.includes("calculatePnL"));
      assert.ok(!runner.includes("optimize("));
      assert.ok(!dataset.includes("alarm"));
      assert.ok(!dataset.includes("Date.now"));
      assert.ok(!hashMod.includes("Date.now"));
      assert.ok(!hashMod.includes("Math.random"));
    });
  });

  describe("CE — RR threshold × theoretical R (Phase B-12p)", () => {
    it("counterfactual RR + frozen B-12h R; no evaluator/path/R engine/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-evaluator-rr-threshold-theoretical-r-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEvaluatorRrThresholdTheoreticalRAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation.ts"));
      assert.ok(!mod.includes("computeTheoreticalTradeRMultiple"));
      assert.ok(!mod.includes("aggregateIndependentTradeRMultipleStatistics"));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
    });
  });

  describe("CD — RR threshold counterfactual (Phase B-12o)", () => {
    it("counterfactual RR only; no evaluator/path/R aggregate/fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-evaluator-rr-threshold-counterfactual.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEvaluatorRrThresholdCounterfactual"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation.ts"));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("aggregateIndependentTradeRMultipleStatistics"));
      assert.ok(!mod.includes("computeTheoreticalTradeRMultiple"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("CC — failure reason deep diagnostic (Phase B-12n)", () => {
    it("consumes B-12l frozen outputs; no evaluator/backtest/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-evaluator-failure-reason-deep-diagnostic.ts"
        ),
        "utf8"
      );
      assert.ok(
        mod.includes("buildHistoricalEvaluatorFailureReasonDeepDiagnostic")
      );
      assert.ok(mod.includes("buildHistoricalEvaluatorFailureReasonAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("trade-evaluation.ts"));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("CB — evaluator diagnostic B-12l integration (Phase B-12m)", () => {
    it("consumes B-12l via lifecycle; no evaluator/backtest/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-evaluator-rule-diagnostic-b12m-integration.ts"
        ),
        "utf8"
      );
      assert.ok(
        mod.includes("integrateB12lFailureReasonIntoEvaluatorRuleDiagnostic")
      );
      assert.ok(mod.includes("buildHistoricalEvaluatorFailureReasonAnalysis"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("fetchBinance"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("BZ — evaluator rule diagnostic (Phase B-12k)", () => {
    it("consumes B-12f/B-12c/B-12g/B-12j outputs; no evaluator/backtest/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-evaluator-rule-diagnostic.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEvaluatorRuleDiagnostic"));
      assert.ok(mod.includes("analyzeIndependentTradeEvaluatorDiagnostic"));
      assert.ok(!/evaluateTradeEvaluation\s*\(/.test(mod));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("aggregateIndependentTradeRMultipleStatistics"));
      assert.ok(!mod.includes("buildHistoricalEntryReferenceQualityAnalysis"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("BY — entry reference quality analysis (Phase B-12j)", () => {
    it("consumes B-12c/B-12g/B-12h/B-12i; no backtest/path/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-entry-reference-quality-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalEntryReferenceQualityAnalysis"));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("aggregateIndependentTradeRMultipleStatistics"));
      assert.ok(!mod.includes("auditIndependentTradeTheoreticalREligibility"));
      assert.ok(!mod.includes("buildHistoricalTheoreticalPerformanceReport"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("BX — historical theoretical performance report (Phase B-12i)", () => {
    it("consumes B-12g/B-12h only; no backtest/path/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-theoretical-performance-report.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("buildHistoricalTheoreticalPerformanceReport"));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("runRealHistoricalBacktest"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("aggregateIndependentTradeRMultipleStatistics"));
      assert.ok(!mod.includes("auditIndependentTradeTheoreticalREligibility"));
      assert.ok(!mod.includes("computeTheoreticalTradeRMultiple"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("BW — independent trade theoretical R eligibility audit (Phase B-12h)", () => {
    it("audits lifecycle/B-12g only; no repair/path/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-independent-trade-r-eligibility-audit.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("auditIndependentTradeTheoreticalREligibility"));
      assert.ok(mod.includes("computeTheoreticalTradeRMultiple"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("aggregateIndependentTradeRMultipleStatistics"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window."));
    });
  });

  describe("BV — independent trade theoretical R-Multiple (Phase B-12g)", () => {
    it("aggregates lifecycle references only; no path/evaluator/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-independent-trade-r-multiple-statistics.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("aggregateIndependentTradeRMultipleStatistics"));
      assert.ok(mod.includes("computeTheoreticalTradeRMultiple"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("realizedPnl"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window."));
    });
  });

  describe("BU — independent trade evaluator diagnostic (Phase B-12f)", () => {
    it("diagnoses B-12c/e only; no evaluator/path/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-independent-trade-evaluator-diagnostic.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("analyzeIndependentTradeEvaluatorDiagnostic"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("validateIndependentTradeStatistics"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window."));
    });
  });

  describe("BT — independent trade statistical validation (Phase B-12e)", () => {
    it("validates B-12c/B-12d only; no rebuild/path/PnL/optimization", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-independent-trade-statistical-validation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("validateIndependentTradeStatistics"));
      assert.ok(mod.includes("WILSON_SCORE_INTERVAL"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("analyzeIndependentTradeStatistics"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window."));
    });
  });

  describe("BS — independent trade analysis (Phase B-12d)", () => {
    it("analyzes B-12c only; no statistics rebuild/path/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-independent-trade-analysis.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("analyzeIndependentTradeStatistics"));
      assert.ok(!mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("computePnL"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window."));
    });
  });

  describe("BR — independent trade statistics (Phase B-12c)", () => {
    it("aggregates B-12b lifecycle only; no path/compose/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-independent-trade-statistics.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("aggregateIndependentTradeStatistics"));
      assert.ok(mod.includes("classifyHistoricalPositionOutcomePolicy"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("computePnL"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window."));
    });
  });

  describe("BQ — independent trade unit lifecycle (Phase B-12b)", () => {
    it("lifecycle from B-10f report; no path/compose/PnL duplicate", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/independent-trade-unit-lifecycle.ts"),
        "utf8"
      );
      assert.ok(mod.includes("buildIndependentTradeLifecycleReport"));
      assert.ok(mod.includes("classifyHistoricalPositionOutcomePolicy"));
      assert.ok(mod.includes("pairHistoricalPositionOutcomeObservationsWithBatch"));
      assert.ok(!mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("computePnL"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window."));
    });
  });

  describe("BP — independent trade unit design (Phase B-12a)", () => {
    it("design contract only; no PnL/execution/optimization/semantics change", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/independent-trade-unit-design-contract.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("INDEPENDENT_TRADE_UNIT_DESIGN_SCHEMA_VERSION"));
      assert.ok(mod.includes("INDEPENDENT_TRADE_UNIT_DECISION_CANDLE_RANGE"));
      assert.ok(mod.includes("INDEPENDENT_TRADE_UNIT_DESIGN_NON_GOALS"));
      assert.ok(!mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize("));
      assert.ok(!mod.includes("parameterSearch("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window."));
      for (const token of [
        "calculatePnL",
        "computePnL",
        "equityCurve",
        "executionSimulation",
      ]) {
        assert.ok(!mod.includes(`function ${token}`));
      }
    });
  });

  describe("BO — historical backtest robustness audit (Phase B-11A)", () => {
    it("audit/report only; reuses B-10f; no PnL/optimization/network", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-backtest-robustness-audit.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("auditHistoricalBacktestRobustness"));
      assert.ok(mod.includes("runHistoricalBacktest"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("computePnL"));
      assert.ok(!mod.includes("equityCurve"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("optimize"));
      assert.ok(!mod.includes("parameterSearch"));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window."));
      assert.ok(!mod.includes("document"));
      assert.ok(!mod.includes("resolveHistoricalPositionPathV1"));
    });
  });

  describe("BN — real historical backtest dataset integration (Phase B-11)", () => {
    it("loader + validation + B-10f; no duplicate engine/PnL/optimization", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const loader = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-ohlcv-dataset-loader.ts"),
        "utf8"
      );
      const validation = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-ohlcv-dataset-validation.ts"
        ),
        "utf8"
      );
      const integration = fs.readFileSync(
        path.join(process.cwd(), "src/wave/real-historical-backtest.ts"),
        "utf8"
      );
      assert.ok(loader.includes("fetchBinanceFuturesHistoricalCandles"));
      assert.ok(validation.includes("validateHistoricalOhlcvDataset"));
      assert.ok(integration.includes("runHistoricalBacktest"));
      assert.ok(!integration.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!integration.includes("aggregateHistoricalPositionOutcomeStatistics"));
      assert.ok(!integration.includes("calculatePnL"));
      assert.ok(!integration.includes("computePnL"));
      assert.ok(!integration.includes("equityCurve"));
      assert.ok(!integration.includes("Date.now"));
      assert.ok(!integration.includes("Math.random"));
      assert.ok(!integration.includes("fetch("));
      assert.ok(!integration.includes("optimize"));
      assert.ok(!integration.includes("parameterSearch"));
      assert.ok(!integration.includes("alarm"));
      assert.ok(!integration.includes("document"));
    });
  });

  describe("BM — historical backtest validation (Phase B-10g)", () => {
    it("audits B-10f only; no compose/PnL/optimization", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-backtest-validation.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("auditHistoricalBacktestReport"));
      assert.ok(mod.includes("runHistoricalBacktest") === false);
      assert.ok(!mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!mod.includes("aggregateHistoricalPositionOutcomeStatistics"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("computePnL"));
      assert.ok(!mod.includes("equityCurve"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("ticker"));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window"));
      assert.ok(!mod.includes("optimize"));
      assert.ok(!mod.includes("parameterSearch"));
    });
  });

  describe("BL — historical backtest runner/report (Phase B-10f)", () => {
    it("B-8 artifact + B-10b path + B-10e stats; no PnL/live/network", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-backtest.ts"),
        "utf8"
      );
      assert.ok(mod.includes("runHistoricalBacktest"));
      assert.ok(mod.includes("buildHistoricalMeasurementArtifact"));
      assert.ok(mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(mod.includes("aggregateHistoricalPositionOutcomeStatistics"));
      assert.ok(mod.includes("pairHistoricalPositionOutcomeObservationsWithBatch"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("computePnL"));
      assert.ok(!mod.includes("equityCurve"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("ticker"));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window"));
      assert.ok(!mod.includes("document"));
      assert.ok(!mod.includes("optimize"));
      assert.ok(!mod.includes("parameterSearch"));
    });
  });

  describe("BK — historical position outcome statistics (Phase B-10e)", () => {
    it("B-10d classification aggregation only; no path replay or PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-position-outcome-statistics.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("aggregateHistoricalPositionOutcomeStatistics"));
      assert.ok(mod.includes("classifyHistoricalPositionOutcomePolicy"));
      assert.ok(mod.includes("winRate_decisive"));
      assert.ok(mod.includes("DECISIVE_RESOLUTIONS"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("computePnL"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window"));
      assert.ok(!mod.includes("document"));
    });
  });

  describe("BJ — historical position outcome policy mapper (Phase B-10d)", () => {
    it("path outcome → policy classification only; no replay/stats/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-position-outcome-policy.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("classifyHistoricalPositionOutcomePolicy"));
      assert.ok(
        mod.includes(
          "POSITION_OUTCOME_POLICY_REFERENCE_PATH_V1_DECISIVE_1_0_PATH_MAP"
        )
      );
      assert.ok(mod.includes("pathResult.outcome"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("aggregateHistoricalMeasurementStatistics"));
      assert.ok(!mod.includes("calculatePnL"));
      assert.ok(!mod.includes("computePnL"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("window"));
      assert.ok(!mod.includes("document"));
    });
  });

  describe("BI — position outcome policy contract (Phase B-10c)", () => {
    it("path outcome semantics only; no path mutation, stats, RR, or trade eval", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const contract = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-position-outcome-policy-contract.ts"
        ),
        "utf8"
      );
      const types = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-position-outcome-policy-types.ts"
        ),
        "utf8"
      );
      assert.ok(
        contract.includes(
          "POSITION_OUTCOME_POLICY_REFERENCE_PATH_V1_DECISIVE_1_0_PATH_MAP"
        )
      );
      assert.ok(
        contract.includes("ProspectiveSetupOutcomeReplayStatus")
      );
      assert.ok(
        !contract.includes("resolveHistoricalPositionPathV1")
      );
      assert.ok(!contract.includes("replayProspectiveSetupOutcome"));
      assert.ok(!contract.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!contract.includes("evaluateTradeEvaluation"));
      assert.ok(!contract.includes("aggregateHistoricalMeasurementStatistics"));
      assert.ok(!contract.includes("WinRate"));
      assert.ok(!contract.includes("calculatePnL"));
      assert.ok(!contract.includes("computePnL"));
      assert.ok(!contract.includes("pnlAmount"));
      assert.ok(!contract.includes("realizedPnl"));
      assert.ok(!contract.includes("unrealizedPnl"));
      assert.ok(!contract.includes("equityCurve"));
      assert.ok(
        !contract.includes('from "./setup/trade-evaluation-contract"')
      );
      assert.ok(!contract.includes("Date.now"));
      assert.ok(!contract.includes("Math.random"));
      assert.ok(!contract.includes("fetch("));
      assert.ok(!contract.includes("alarm"));
      assert.ok(!contract.includes("window"));
      assert.ok(!contract.includes("document"));
      assert.ok(
        types.includes("ClassifyHistoricalPositionOutcomePolicy")
      );
      assert.ok(
        !types.includes("function classifyHistoricalPositionOutcomePolicy")
      );
    });
  });

  describe("BH — batch historical position path (Phase B-10b)", () => {
    it("artifact batch; B-10a + B-9b filter; no compose/evaluator/stats", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-position-path-batch.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("runHistoricalPositionPathBatch"));
      assert.ok(mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(mod.includes("selectHistoricalMeasurementEntries"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("presentWaveScannerRow"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("win rate"));
      assert.ok(!mod.includes("PnL"));
    });
  });

  describe("BG — historical position path V1 (Phase B-10a)", () => {
    it("artifact entry + B-6 replay; no compose/evaluator/UI/PnL", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-position-path.ts"),
        "utf8"
      );
      assert.ok(mod.includes("resolveHistoricalPositionPathV1"));
      assert.ok(mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(mod.includes("resolveProspectiveStructuralInvalidation"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("runProductionWaveScanner"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("presentWaveScannerRow"));
      assert.ok(!mod.includes("wave-scanner-page"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("leverage"));
      assert.ok(!mod.includes("slippage"));
      assert.ok(!mod.includes("profit"));
      assert.ok(!mod.includes("PnL"));
      assert.ok(!mod.includes("win rate"));
    });
  });

  describe("B9e — historical measurement dimension statistics (Phase B-9e)", () => {
    it("artifact dimension grouping; B-9b/c/d reuse; no PnL or pipeline", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-measurement-dimension-statistics.ts"
        ),
        "utf8"
      );
      assert.ok(
        mod.includes("aggregateHistoricalMeasurementDimensionStatistics")
      );
      assert.ok(mod.includes("selectHistoricalMeasurementEntries"));
      assert.ok(mod.includes("resolveCrossOutcomeColumn"));
      assert.ok(mod.includes("resolveHistoricalMeasurementRrBucketRow"));
      assert.ok(mod.includes("evaluation.production?.familyId"));
      assert.ok(!mod.includes("runProductionWaveScanner"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("profit"));
      assert.ok(!mod.includes("PnL"));
      assert.ok(!mod.includes("win rate"));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("B9d — historical measurement RR statistics (Phase B-9d)", () => {
    it("artifact RR buckets only; filter/outcome reuse; no PnL or pipeline", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-measurement-rr-statistics.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("aggregateHistoricalMeasurementRRStatistics"));
      assert.ok(mod.includes("selectHistoricalMeasurementEntries"));
      assert.ok(mod.includes("references.rr.ratio"));
      assert.ok(mod.includes("resolveCrossOutcomeColumn"));
      assert.ok(!mod.includes("runProductionWaveScanner"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("profit"));
      assert.ok(!mod.includes("PnL"));
      assert.ok(!mod.includes("win rate"));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("B9c — historical measurement cross statistics (Phase B-9c)", () => {
    it("artifact cross-tab only; B-9b filter reuse; no win/loss or pipeline", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-measurement-cross-statistics.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("aggregateHistoricalMeasurementCrossStatistics"));
      assert.ok(mod.includes("selectHistoricalMeasurementEntries"));
      assert.ok(mod.includes("NULL_OUTCOME"));
      assert.ok(!mod.includes("runProductionWaveScanner"));
      assert.ok(!mod.includes("buildHistoricalMeasurementArtifact"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("win rate"));
      assert.ok(!mod.includes("WIN"));
      assert.ok(!mod.includes("LOSS"));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("B9b — historical measurement statistics filter (Phase B-9b)", () => {
    it("artifact + B-9a reuse; cohorts[]; denominators; no pipeline", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-measurement-statistics-filter.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("aggregateHistoricalMeasurementStatisticsFiltered"));
      assert.ok(mod.includes("aggregateHistoricalMeasurementStatistics"));
      assert.ok(mod.includes("entry.cohorts.includes"));
      assert.ok(mod.includes("denominatorId"));
      assert.ok(!mod.includes("runProductionWaveScanner"));
      assert.ok(!mod.includes("buildHistoricalMeasurementArtifact"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("resolveHistoricalMeasurementCohorts"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("win rate"));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("B9 — historical measurement statistics core (Phase B-9a)", () => {
    it("artifact-only aggregation; no pipeline rerun or mutation", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-measurement-statistics.ts"
        ),
        "utf8"
      );
      assert.ok(mod.includes("aggregateHistoricalMeasurementStatistics"));
      assert.ok(mod.includes("isPathMeasuredOutcome"));
      assert.ok(!mod.includes("runProductionWaveScanner"));
      assert.ok(!mod.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(!mod.includes("buildHistoricalMeasurementArtifact"));
      assert.ok(!mod.includes("buildHistoricalCandidateMeasurementsAtEvaluationBar"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("runWaveScan"));
      assert.ok(!mod.includes("presentWaveScannerRow"));
      assert.ok(!mod.includes("wave-scanner-page"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("Math.random"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("win rate"));
    });
  });

  describe("BF — historical measurement artifact boundary (Phase B-8f)", () => {
    it("schema 1.0, deterministic serialize, cohorts[], no fs/presentation/stats", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-measurement-artifact.ts"),
        "utf8"
      );
      assert.ok(mod.includes("serializeHistoricalMeasurementArtifact"));
      assert.ok(mod.includes("validateHistoricalMeasurementArtifact"));
      assert.ok(mod.includes("buildHistoricalCandidateMeasurementsAtEvaluationBar"));
      assert.ok(mod.includes("cohorts"));
      assert.ok(mod.includes("HISTORICAL_MEASUREMENT_SCHEMA_VERSION"));
      assert.ok(mod.includes("buildHistoricalMeasurementSnapshotId"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("evaluateTradeEvaluation"));
      assert.ok(!mod.includes("presentWaveScannerRow"));
      assert.ok(!mod.includes("writeFileSync"));
      assert.ok(!mod.includes("generatedAt"));
      assert.ok(!mod.includes("Date.now"));
      assert.ok(!mod.includes("fetch("));
      assert.ok(!mod.includes("win rate"));
      assert.ok(!mod.includes("alarm"));
    });
  });

  describe("BE — historical candidate cohort expansion (Phase B-8e)", () => {
    it("uses production collection; cohort overlap; snapshotId unchanged", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const mod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/historical-candidate-cohort.ts"),
        "utf8"
      );
      const prod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/production-wave-scanner.ts"),
        "utf8"
      );
      assert.ok(mod.includes("resolveHistoricalMeasurementCohorts"));
      assert.ok(mod.includes("buildHistoricalCandidateMeasurementsAtEvaluationBar"));
      assert.ok(mod.includes("selectDisplayProspectiveCandidate"));
      assert.ok(mod.includes("buildHistoricalMeasurementRecord"));
      assert.ok(!mod.includes("detectProspectiveSetupProduction"));
      assert.ok(!mod.includes("replayProspectiveSetupOutcome"));
      assert.ok(!mod.includes("formatOutcomeReplay"));
      assert.ok(!mod.includes("alarm"));
      assert.ok(!mod.includes("writeFileSync"));
      assert.ok(prod.includes("composeProductionCandidateRowsForSymbol"));
      assert.ok(prod.includes("resolveProductionCompositionAtEvaluationBar"));
      assert.ok(!mod.includes("snapshotId:"));
    });
  });

  describe("BD — historical measurement assembly (Phase B-8d)", () => {
    it("B-8b eval + B-7a mapper + B-6 replay; no presentation/alarm/stats", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const assembly = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-measurement-assembly.ts"
        ),
        "utf8"
      );
      assert.ok(assembly.includes("buildHistoricalMeasurementRecord"));
      assert.ok(assembly.includes("buildProspectiveSetupOutcomeReplayInput"));
      assert.ok(assembly.includes("replayProspectiveSetupOutcome"));
      assert.ok(assembly.includes("buildHistoricalMeasurementSnapshotId"));
      assert.ok(assembly.includes("HISTORICAL_MEASUREMENT_SCHEMA_VERSION"));
      assert.ok(assembly.includes("evaluateTradeEvaluation"));
      assert.ok(!assembly.includes("enrichProspectiveSetupOutcomeReplay"));
      assert.ok(!assembly.includes("mapProspectiveSetupOutcomeReplayPresentation"));
      assert.ok(!assembly.includes("WaveScannerOutcomeReplayPresentation"));
      assert.ok(!assembly.includes("formatOutcomeReplay"));
      assert.ok(!assembly.includes("fetch("));
      assert.ok(!assembly.includes("alarm"));
      assert.ok(!assembly.includes("wave-scanner-page"));
      assert.ok(!assembly.includes("win rate"));
      assert.ok(!assembly.includes("writeFileSync"));
    });
  });

  describe("BC — historical walk-forward runner (Phase B-8c)", () => {
    it("explicit E loop, no replay/network/time/cohort/statistics", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const runner = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-production-walk-forward.ts"
        ),
        "utf8"
      );
      assert.ok(runner.includes("runHistoricalProductionWalkForward"));
      assert.ok(runner.includes("composeProductionWaveScannerForSymbol"));
      assert.ok(runner.includes("evaluationBarIndex: e"));
      assert.ok(!runner.includes("Date.now"));
      assert.ok(!runner.includes("Math.random"));
      assert.ok(!runner.includes("fetch("));
      assert.ok(!runner.includes("replayProspectiveSetupOutcome"));
      assert.ok(!runner.includes("enrichProspectiveSetupOutcomeReplay"));
      assert.ok(!runner.includes("cohort"));
      assert.ok(!runner.includes("alarm"));
      assert.ok(!runner.includes("wave-scanner-page"));
      assert.ok(!runner.includes("presentWaveScannerRow"));
      assert.ok(!runner.includes("evaluateTradeEvaluation"));
    });
  });

  describe("BB — historical compose at evaluation bar (Phase B-8b)", () => {
    it("explicit E, scoped prefix scan, no ticker/replay/alarm in compose path", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const prod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/production-wave-scanner.ts"),
        "utf8"
      );
      const policy = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/historical-production-compose-policy.ts"
        ),
        "utf8"
      );
      const composeCore = prod.slice(
        prod.indexOf("export function resolveProductionCompositionAtEvaluationBar"),
        prod.indexOf("export function composeProductionCandidateRowsForSymbol")
      );
      assert.ok(prod.includes("ProductionWaveScannerSymbolComposeOptions"));
      assert.ok(prod.includes("composeOptions?.evaluationBarIndex"));
      assert.ok(composeCore.includes("candles.slice(0, evaluationBarIndex + 1)"));
      assert.ok(composeCore.includes("scanReport: tradeContext.scanReport"));
      assert.ok(!composeCore.includes("enrichProspectiveSetupOutcomeReplay"));
      assert.ok(!composeCore.includes("replayProspectiveSetupOutcome"));
      assert.ok(!prod.includes("fetch("));
      assert.ok(!policy.includes("fetch("));
      assert.ok(policy.includes("HISTORICAL_AS_OF_EVAL_LIVE_MARKET_PRICE_POLICY"));
      assert.ok(policy.includes("resolveHistoricalAsOfEvalLiveMarketPrice"));
      assert.ok(!policy.includes("alarm"));
      assert.ok(!policy.includes("wave-scanner-page"));
    });
  });

  describe("BA — historical measurement contract (Phase B-8a)", () => {
    it("contract only; no browser, alarm, network, replay mutation, or UI canonical model", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const contract = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/historical-measurement-contract.ts"
        ),
        "utf8"
      );
      const types = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/historical-measurement-types.ts"
        ),
        "utf8"
      );
      assert.ok(contract.includes("HISTORICAL_MEASUREMENT_SCHEMA_VERSION"));
      assert.ok(contract.includes("buildHistoricalMeasurementSnapshotId"));
      assert.ok(
        contract.includes("PROSPECTIVE_SETUP_OUTCOME_REPLAY_DEFAULT_HORIZON_BARS")
      );
      assert.ok(!contract.includes("evaluateTradeEvaluation"));
      assert.ok(!contract.includes("replayProspectiveSetupOutcome"));
      assert.ok(!contract.includes("fetch("));
      assert.ok(!contract.includes("alarm"));
      assert.ok(!types.includes("wave-scanner-presentation"));
      assert.ok(!types.includes("WaveScannerRowPresentation"));
      assert.ok(!types.includes("WaveScannerOutcomeReplayPresentation"));
      assert.ok(types.includes("TradeEvaluationResult"));
      assert.ok(types.includes("ProspectiveSetupOutcomeReplayResult"));
      assert.ok(!types.includes("ProspectiveSetupOutcomeReplayStatus"));
    });
  });

  describe("AR — prospective setup outcome replay (Phase B-6)", () => {
    it("post-eval candles only; no lookahead; no network; isolated from trade eval", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const replay = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/prospective-setup-outcome-replay.ts"
        ),
        "utf8"
      );
      const contract = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/prospective-setup-outcome-replay-contract.ts"
        ),
        "utf8"
      );
      const presentation = fs.readFileSync(
        path.join(process.cwd(), "src/wave/wave-scanner-presentation.ts"),
        "utf8"
      );
      const evalTs = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/trade-evaluation.ts"),
        "utf8"
      );
      assert.ok(replay.includes("evalIdx + 1"));
      assert.ok(replay.includes("AMBIGUOUS"));
      assert.ok(!replay.includes("fetch("));
      assert.ok(!replay.includes("Date.now"));
      assert.ok(!replay.includes("Math.random"));
      assert.ok(contract.includes("PROSPECTIVE_SETUP_OUTCOME_REPLAY_DEFAULT_HORIZON_BARS"));
      assert.ok(!presentation.includes("replayProspectiveSetupOutcome"));
      assert.ok(!evalTs.includes("replayProspectiveSetupOutcome"));
    });
  });

  describe("AQ — setup validity / structural invalidation (Phase B-5)", () => {
    it("live breach contract; structural inv != stop order; no fetch in domain", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const contract = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/trade-evaluation-contract.ts"),
        "utf8"
      );
      const evalTs = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/trade-evaluation.ts"),
        "utf8"
      );
      const presentation = fs.readFileSync(
        path.join(process.cwd(), "src/wave/wave-scanner-presentation.ts"),
        "utf8"
      );
      const page = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-page.ts"),
        "utf8"
      );
      const inv = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/prospective-structural-invalidation.ts"
        ),
        "utf8"
      );
      assert.ok(contract.includes("TRADE_EVALUATION_STRUCTURAL_INVALIDATION_BREACH"));
      assert.ok(evalTs.includes("isStructuralInvalidationBreached"));
      assert.ok(evalTs.includes("liveMarketPrice"));
      assert.ok(evalTs.includes("structuralInvalidationReferencePrice"));
      assert.ok(!evalTs.includes("fetch("));
      assert.ok(presentation.includes("resolveProspectiveStructuralInvalidation"));
      assert.ok(presentation.includes("structuralInvalidationReferencePrice"));
      assert.ok(!page.includes("isStructuralInvalidationBreached"));
      assert.ok(inv.includes("not a stop"));
      assert.ok(evalTs.includes("SETUP_INVALIDATED"));
    });
  });

  describe("AP — live entry freshness (Phase B-4)", () => {
    it("live price only for freshness; domain has no fetch; refs unchanged", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const evalTs = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/trade-evaluation.ts"),
        "utf8"
      );
      const presentation = fs.readFileSync(
        path.join(process.cwd(), "src/wave/wave-scanner-presentation.ts"),
        "utf8"
      );
      const page = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-page.ts"),
        "utf8"
      );
      const app = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-app.ts"),
        "utf8"
      );
      const refs = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/prospective-reference-evaluation.ts"),
        "utf8"
      );
      assert.ok(evalTs.includes("liveMarketPrice"));
      assert.ok(!evalTs.includes("fetch("));
      assert.ok(!evalTs.includes("Binance"));
      assert.ok(presentation.includes("liveMarketPrice"));
      assert.ok(presentation.includes("evaluationPrice"));
      assert.ok(!page.includes("evaluateEntryFreshness"));
      assert.ok(!page.includes("tradeEvaluationCanonicalRr"));
      assert.ok(app.includes("liveMarketPriceBySymbol"));
      assert.ok(app.includes("getTickerPrice"));
      assert.ok(!app.includes("setInterval") || !app.match(/setInterval[\s\S]*tradeEvaluation/));
      assert.ok(refs.includes("readyForFurtherEvaluation"));
      assert.ok(!refs.includes("liveMarketPrice"));
    });
  });

  describe("AO — trade evaluation layer (Phase B)", () => {
    it("min RR 1.5, entry tolerance 1%, no Fib/BUY/sell; domain not in browser", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const contract = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/trade-evaluation-contract.ts"),
        "utf8"
      );
      const evalTs = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/trade-evaluation.ts"),
        "utf8"
      );
      const refs = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/prospective-reference-evaluation.ts"),
        "utf8"
      );
      const page = fs.readFileSync(
        path.join(process.cwd(), "src/browser/wave-scanner-page.ts"),
        "utf8"
      );
      const presentation = fs.readFileSync(
        path.join(process.cwd(), "src/wave/wave-scanner-presentation.ts"),
        "utf8"
      );
      assert.ok(contract.includes("TRADE_EVALUATION_MIN_RR = 1.5"));
      assert.ok(contract.includes("TRADE_EVALUATION_ENTRY_FRESHNESS_TOLERANCE = 0.01"));
      assert.ok(evalTs.includes("resolveFirstFailure"));
      assert.ok(evalTs.includes("tradeEvaluationCanonicalRr"));
      assert.ok(!evalTs.includes("fibExtensionPrice"));
      assert.ok(presentation.includes("evaluateTradeEvaluation"));
      assert.ok(page.includes("formatTradeEvaluationDetailsSection"));
      assert.ok(page.includes("formatTradeEvaluationStatusColumn"));
      assert.ok(!page.includes("evaluateTradeEvaluation"));
      assert.ok(presentation.includes("mapTradeEvaluationPresentation"));
      assert.ok(!page.includes("TRADE_EVALUATION_MIN_RR"));
      assert.ok(refs.includes("readyForFurtherEvaluation"));
      assert.ok(!refs.includes("TRADE_EVALUATION"));
    });
  });

  describe("AL — prospective displacement equality target (14N-L)", () => {
    it("anchor + evaluation close only; no path envelope / Fib / ATR in reference target", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const policy = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/prospective-open-leg-displacement-equality-policy.ts"
        ),
        "utf8"
      );
      const refs = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/prospective-reference-evaluation.ts"),
        "utf8"
      );
      const prod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/prospective-setup-production.ts"),
        "utf8"
      );
      assert.ok(policy.includes("PROSPECTIVE_OPEN_LEG_DISPLACEMENT_EQUALITY"));
      assert.ok(policy.includes("projectProspectiveOpenLegDisplacementEqualityTarget"));
      assert.ok(policy.includes("Does not use observedHigh"));
      assert.ok(refs.includes("projectProspectiveOpenLegDisplacementEqualityTarget"));
      assert.ok(!refs.includes("observedHigh"));
      assert.ok(!refs.includes("observedLow"));
      assert.ok(!refs.includes("fibExtensionPrice"));
      assert.ok(!refs.includes("ATR"));
      assert.ok(!prod.includes("fibExtensionPrice"));
    });
  });

  describe("AI — production prospective setup (14N-H)", () => {
    it("scoped context; no legacy POTENTIAL as production evidence", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const prod = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/prospective-setup-production.ts"),
        "utf8"
      );
      const ctx = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/trade-setup-context.ts"),
        "utf8"
      );
      assert.ok(prod.includes("usesLegacyPotentialAsProductionEvidence: false"));
      assert.ok(
        prod.includes("CONFIRMED_SWING_AFTER_COMPLETED_ENDPOINT") ||
          prod.includes("PRODUCTION_TRANSITION_RULE_ID")
      );
      assert.ok(ctx.includes("buildTradeSetupEvaluationContextWithScopedAnalysis"));
      assert.ok(!prod.includes("fibExtensionPrice"));
    });
  });

  describe("AH — open structural leg (14N-G)", () => {
    it("evaluation-scoped anchor only; no fake pivot; no target", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/open-structural-leg.ts"),
        "utf8"
      );
      assert.ok(file.includes("resolveOpenStructuralLeg"));
      assert.ok(file.includes("observationEndIndex"));
      assert.ok(!file.includes("endPivot"));
      assert.ok(!file.includes("fibExtensionPrice"));
      assert.ok(!file.includes("confirmedEnd"));
    });
  });

  describe("AG — evaluation-scoped analysis (14N-F)", () => {
    it("slice before engine; no filter-after-analysis; no target/ratio", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/wave/evaluation-scoped-analysis.ts"),
        "utf8"
      );
      assert.ok(file.includes("candles.slice(0, evaluationBarIndex + 1)"));
      assert.ok(file.includes("effectiveCandles"));
      assert.ok(file.includes("analyzeWaveAtEvaluationBar"));
      assert.ok(!file.includes("fibExtensionPrice"));
      assert.ok(!file.includes("flatWaves.filter"));
    });
  });

  describe("AF — prospective setup contract (14N-E)", () => {
    it("historical setups preserved; no target/ratio/future evidence", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/prospective-setup-contract.ts"),
        "utf8"
      );
      assert.ok(file.includes("resolveProspectiveSetupContract"));
      assert.ok(file.includes("prospectiveWaveLabel = null"));
      assert.ok(!file.includes("fibExtensionPrice"));
      assert.ok(!file.includes("analyzeWave"));
    });
  });

  describe("AE — trade setup temporal semantics (14N-D)", () => {
    it("setup confirmed != prospective; objective eligibility separate", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/trade-setup-temporal-semantics.ts"),
        "utf8"
      );
      assert.ok(file.includes("resolveTradeSetupTemporalContext"));
      assert.ok(file.includes("OBJECTIVE_ALREADY_COMPLETED"));
      assert.ok(file.includes("EntryPlan eligibility"));
      assert.ok(!file.includes("fibExtensionPrice"));
      assert.ok(!file.includes("BUY"));
    });
  });

  describe("AD — objective wave resolution (14N-C)", () => {
    it("no current+1 objective, no target price, setup confirmed != objective resolved", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/objective-wave-resolution.ts"),
        "utf8"
      );
      const policy = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/fibonacci-projection-policy.ts"),
        "utf8"
      );
      assert.ok(file.includes("resolveObjectiveWaveContext"));
      assert.ok(file.includes("OBJECTIVE_WAVE_UNRESOLVED"));
      assert.ok(file.includes("currentWave+1"));
      assert.ok(!file.match(/objectiveWaveLabel\s*=\s*lookupNextImpulseLegLabel/));
      assert.ok(!file.includes("fibExtensionPrice"));
      assert.ok(policy.includes("PRODUCTION_FIBONACCI_PROJECTION_POLICIES"));
    });
  });

  describe("AC — wave projection context (14N-B)", () => {
    it("characterizes relationships without production policy or ratio selection", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const ctx = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/wave-projection-context.ts"),
        "utf8"
      );
      const policy = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/fibonacci-projection-policy.ts"),
        "utf8"
      );
      assert.ok(ctx.includes("resolveWaveProjectionContext"));
      assert.ok(ctx.includes("OBJECTIVE_WAVE_UNRESOLVED"));
      assert.ok(!ctx.includes("1.618"));
      assert.ok(!ctx.includes("nearestFibMatch"));
      assert.ok(policy.includes("PRODUCTION_FIBONACCI_PROJECTION_POLICIES"));
    });
  });

  describe("AB — Fibonacci anchor semantics (14M)", () => {
    it("production policy registry empty; no implicit anchor model in resolver", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const policy = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/fibonacci-projection-policy.ts"),
        "utf8"
      );
      const semantics = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/fibonacci-anchor-semantics.ts"),
        "utf8"
      );
      assert.ok(policy.includes("PRODUCTION_FIBONACCI_PROJECTION_POLICIES"));
      assert.ok(policy.includes("anchorModel"));
      assert.ok(policy.includes("ANCHOR_TEMPORALLY_INVALID"));
      assert.ok(!policy.includes("DEFAULT_FIB"));
      assert.ok(!semantics.includes("fetch("));
      assert.ok(!semantics.includes("analyzeWave"));
    });
  });

  describe("AA — Fibonacci projection policy (14L)", () => {
    it("no implicit ratio or nearestMatch in production policy registry", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const policy = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/fibonacci-projection-policy.ts"),
        "utf8"
      );
      const sources = fs.readFileSync(
        path.join(
          process.cwd(),
          "src/wave/setup/objective-target-candidate-sources.ts"
        ),
        "utf8"
      );
      assert.ok(policy.includes("PRODUCTION_FIBONACCI_PROJECTION_POLICIES"));
      assert.ok(!policy.includes("nearestFibMatch"));
      assert.ok(!policy.includes("DEFAULT_FIB"));
      assert.ok(sources.includes("TARGET_RATIO_POLICY_MISSING"));
    });
  });

  describe("Z — production objective target contract (14K)", () => {
    it("production context builder does not run engine or fetch", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/objective-target-production-context.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("analyzeWaveWithDiagnostics"));
      assert.ok(!text.includes("binance"));
      assert.ok(!text.includes("fibExtensionPrice"));
    });

    it("candidate sources still require attestation for fib and wave structure", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/objective-target-candidate-sources.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("attestedFibonacciProjection"));
      assert.ok(text.includes("attestedWaveStructureTarget"));
      assert.ok(!text.includes("nearestSwing"));
    });
  });

  describe("Y — scope-aware stop reference (14J)", () => {
    it("segment stop model geometry unchanged; track model requires TRACK_SCOPE and entry reference", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/stop-loss-model.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("evaluateTrackScopeInvalidationReference"));
      assert.ok(text.includes("invalidationPrice >= envelopeLow"));
      assert.ok(text.includes("selectedEntryReference"));
      assert.ok(!text.includes("candles"));
      assert.ok(!text.includes("ATR"));
    });

    it("catalog lists segment model before track model for impulse-continuation", async () => {
      const { listStopLossModelsForSetupType } = await import(
        "../setup/stop-loss-model-catalog"
      );
      const ids = listStopLossModelsForSetupType("impulse-continuation");
      assert.deepEqual(ids[0], "SCENARIO_INVALIDATION_REFERENCE");
      assert.ok(ids.includes("TRACK_SCOPE_INVALIDATION_REFERENCE"));
    });
  });

  describe("X — invalidation scope / stop contract (14I)", () => {
    it("stop-loss-model geometry unchanged; scope layer is reporting-only", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const scope = fs.readFileSync(
        path.join(process.cwd(), "src/validation/real-market-invalidation-scope.ts"),
        "utf8"
      );
      const model = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/stop-loss-model.ts"),
        "utf8"
      );
      assert.ok(scope.includes("enumerateScenarioInvalidationCandidates"));
      assert.ok(!scope.includes("evaluateStopLossModel"));
      assert.ok(model.includes("invalidationPrice >= envelopeLow"));
      assert.ok(!scope.includes("ATR"));
      assert.ok(!scope.includes("nearestSwing"));
    });

    it("enumerateScenarioInvalidationCandidates does not alter resolveScenarioInvalidation", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/wave-scenarios.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("function resolveScenarioInvalidation"));
      assert.ok(text.includes("export function enumerateScenarioInvalidationCandidates"));
      const resolveBody = text.slice(
        text.indexOf("export function resolveScenarioInvalidation"),
        text.indexOf("export interface ScenarioInvalidationCandidate")
      );
      assert.ok(!resolveBody.includes("enumerateScenarioInvalidationCandidates"));
    });
  });

  describe("W — stop reference diagnostics (14H)", () => {
    it("stop diagnostics layer does not change stop-loss-model geometry", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const diag = fs.readFileSync(
        path.join(process.cwd(), "src/validation/real-market-stop-diagnostics.ts"),
        "utf8"
      );
      const model = fs.readFileSync(
        path.join(process.cwd(), "src/wave/setup/stop-loss-model.ts"),
        "utf8"
      );
      assert.ok(diag.includes("evaluateStopLossModel"));
      assert.ok(
        diag.includes("outcomeRef.stopPrice") || diag.includes("ref.stopPrice")
      );
      assert.ok(!diag.includes("ATR"));
      assert.ok(!model.includes("ATR"));
    });

    it("validation stop diagnostics do not alter confirmation or target layers", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/validation/real-market-stop-diagnostics.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("buildTargetModelReport"));
      assert.ok(!text.includes("resolveTradeSetupLifecycleStatus"));
      assert.ok(!text.includes("attestedFibonacciProjection"));
    });
  });

  describe("V — upstream structural invalidation (14G)", () => {
    it("wave-detector exposes Wave 2 boundary without separate formula", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/wave-detector.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("wave2StructuralInvalidationPrice"));
      assert.ok(text.includes("applyWave2InvalidationRule"));
      assert.ok(!text.includes("ATR"));
      assert.ok(!text.includes("nearestSwing"));
    });

    it("invalidation wiring does not add execution or confirmation shortcuts", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/wave-detector.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("BUY"));
      assert.ok(!text.includes("SELL"));
      assert.ok(!text.includes("stopLoss"));
    });
  });

  describe("U — production setup confirmation / invalidation (14F)", () => {
    it("trade-setup-rules do not shortcut ACTIVE or POTENTIAL into CONFIRMED", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/trade-setup-rules.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("resolveTradeSetupLifecycleStatus"));
      assert.ok(!text.includes("scenarioStatus === \"ACTIVE\"") || text.includes('row.scenarioStatus === "ACTIVE"'));
      assert.ok(!text.includes("POTENTIAL") || text.includes('w.status === "POTENTIAL"'));
      assert.ok(!text.includes("return \"CONFIRMED\"") || text.includes("confirmReady"));
    });

    it("setup reference levels map existing scanner invalidation only", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/setup-rules.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("SCENARIO_INVALIDATION"));
      assert.ok(text.includes("row.invalidation.available"));
      assert.ok(!text.includes("attestedFibonacciProjection"));
    });

    it("validation diagnostics stay reporting-only", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/validation/real-market-setup-diagnostics.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("buildConditionSummary"));
      assert.ok(!text.includes("resolveTradeSetupLifecycleStatus"));
      assert.ok(!text.includes("return \"CONFIRMED\""));
    });
  });

  describe("T — real market validation (14E)", () => {
    it("validation runner script uses Binance provider and pipeline APIs", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const script = fs.readFileSync(
        path.join(process.cwd(), "scripts/validate-real-market.ts"),
        "utf8"
      );
      assert.ok(script.includes("runRealMarketValidation"));
      assert.ok(!script.includes("detectWaves"));
      assert.ok(!script.includes("buildWaveScenarios"));

      const validation = fs.readFileSync(
        path.join(process.cwd(), "src/validation/real-market-validation.ts"),
        "utf8"
      );
      assert.ok(validation.includes("runWaveScan"));
      assert.ok(validation.includes("buildTradeSetupEvaluationPipeline"));
      assert.ok(validation.includes("BinanceFuturesOhlcvProvider"));
      assert.ok(!validation.includes("attestedFibonacciProjection"));
      assert.ok(!validation.includes("attestedAbcProjection"));
      assert.ok(!validation.includes("candles.length - 1"));
    });

    it("wave/setup layers do not import real-market validation or Binance", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const dir = path.join(process.cwd(), "src/wave/setup");
      const names = fs.readdirSync(dir).filter((n) => n.endsWith(".ts"));
      for (const name of names) {
        const text = fs.readFileSync(path.join(dir, name), "utf8");
        assert.ok(!text.includes("real-market-validation"));
        assert.ok(!text.includes("binance"));
      }
    });

    it("real-market validation tests stay offline", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/validation/__tests__/real-market-validation.test.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("runRealMarketValidation"));
      assert.ok(!text.includes("BinanceFuturesOhlcvProvider"));
    });
  });

  describe("S — MVP E2E fixture validation (14D.11)", () => {
    it("fixture validation tests are TEST_ONLY and do not import Binance", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/__tests__/mvp-e2e-fixture-validation.test.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("TEST_ONLY"));
      assert.ok(!text.includes("fetch("));
      assert.ok(!/from\s+["'].*binance/i.test(text));
      assert.ok(!text.includes("candles.length - 1"));
    });

    it("fixture helpers use pipeline API without hidden target generation", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/__tests__/fixtures/mvp-e2e-fixtures.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("buildTradeSetupEvaluationPipeline"));
      assert.ok(!text.includes("fibExtensionPrice"));
      assert.ok(!text.includes("analyzeWave"));
    });
  });

  describe("R — objective target evaluation wiring (14D.10)", () => {
    it("evaluation composition wires candidates → selection → target without RR math", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/trade-setup-evaluation.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("buildObjectiveTargetCandidateReport"));
      assert.ok(text.includes("applyObjectiveTargetSelectionPolicy"));
      assert.ok(text.includes("entryPlanWithSelectedObjectiveTarget"));
      assert.ok(text.includes("buildTargetModelReport"));
      assert.ok(!text.includes("fibExtensionPrice"));
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("runWaveScan"));
    });

    it("pipeline passes objective context by symbol only", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/trade-setup-evaluation-pipeline.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("objectiveTargetSourceContextBySymbol"));
      assert.ok(text.includes("buildTradeSetupEvaluationSnapshot"));
      assert.ok(!text.includes("buildObjectiveTargetCandidateReport"));
    });
  });

  describe("Q — objective target selection policy (14D.9)", () => {
    it("selection layer does not run wave engine or compute targets", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/objective-target-selection.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("fibExtensionPrice"));
      assert.ok(!text.includes("buildObjectiveTargetCandidateReport"));
      assert.ok(!text.includes("binance"));
    });

    it("selection types exclude quality ranking vocabulary", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const files = [
        "objective-target-selection-types.ts",
        "objective-target-selection-policy.ts",
      ];
      for (const name of files) {
        const text = fs.readFileSync(
          path.join(process.cwd(), "src/wave/setup", name),
          "utf8"
        );
        assert.ok(!text.includes("bestTarget"));
        assert.ok(!text.includes("probability"));
        assert.ok(!text.includes("optimalTarget"));
      }
    });
  });

  describe("P — objective target candidate sources (14D.8)", () => {
    it("candidate source layer does not run wave engine, scanner, or swing detection", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/objective-target-candidate-sources.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("detectSwings"));
      assert.ok(!text.includes("detectWaves"));
      assert.ok(!text.includes("binance"));
      assert.ok(!text.includes("buildWaveScenarios"));
    });

    it("candidate layer has no selection or ranking API", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const dir = path.join(process.cwd(), "src/wave/setup");
      const files = [
        "objective-target-candidate-sources.ts",
        "objective-target-candidate-types.ts",
      ];
      for (const name of files) {
        const text = fs.readFileSync(path.join(dir, name), "utf8");
        assert.ok(!text.includes("selectBestTarget"));
        assert.ok(!text.includes("rankTargets"));
        assert.ok(!text.includes("chooseTarget"));
      }
    });

    it("target-model.ts unchanged in selection responsibility", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(process.cwd(), "src/wave/setup/target-model.ts");
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("objective-target-candidate"));
      assert.ok(!text.includes("selectBest"));
    });
  });

  describe("O — trade setup evaluation pipeline wiring (14D.7)", () => {
    it("pipeline wires scanner → setup → entry plan → snapshot without new engine imports", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/trade-setup-evaluation-pipeline.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("detectSetups"));
      assert.ok(text.includes("buildEntryPlansFromSetupReport"));
      assert.ok(text.includes("buildTradeSetupEvaluationSnapshot"));
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("binance"));
      assert.ok(!text.includes("buildEntryModelReport"));
      assert.ok(!text.includes("buildRiskRewardReport"));
      assert.ok(!text.includes("candles.length - 1"));
    });

    it("pipeline types exclude trade execution vocabulary", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/trade-setup-evaluation-pipeline-types.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      for (const token of ["BUY", "SELL", "LONG", "SHORT", "positionSize"]) {
        assert.ok(!text.includes(token), token);
      }
    });
  });

  describe("N — trade setup evaluation composition (14D.6)", () => {
    it("composition module does not import wave engine, scanner, Binance, or diagnostics", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/trade-setup-evaluation.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(!text.includes("analyzeWave"));
      assert.ok(!text.includes("runWaveScan"));
      assert.ok(!text.includes("binance"));
      assert.ok(!text.includes("wave-diagnostics"));
      assert.ok(!text.includes("multi-timeframe"));
    });

    it("composition delegates to model builders without inline RR or fallback prices", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/trade-setup-evaluation.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      assert.ok(text.includes("buildEntryModelReport"));
      assert.ok(text.includes("buildStopLossReport"));
      assert.ok(text.includes("buildTargetModelReport"));
      assert.ok(text.includes("buildRiskRewardReport"));
      assert.ok(!text.includes("riskAmount"));
      assert.ok(!text.includes("rewardAmount"));
      assert.ok(!text.includes("EXPLICIT_OBJECTIVE_TARGET"));
      assert.ok(!text.includes("candles.length - 1"));
    });

    it("evaluation snapshot types exclude trade signal vocabulary", async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const file = path.join(
        process.cwd(),
        "src/wave/setup/trade-setup-evaluation-types.ts"
      );
      const text = fs.readFileSync(file, "utf8");
      for (const token of ["BUY", "SELL", "LONG", "SHORT", "ENTER", "DO_NOT_ENTER"]) {
        assert.ok(!text.includes(token), token);
      }
    });
  });
});
