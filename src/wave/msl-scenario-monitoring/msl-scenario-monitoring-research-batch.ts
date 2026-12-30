import type { Candle, SwingConfig } from "../types";
import { buildMarketStructureDescriptiveConfluenceSurfaceContext } from "../market-structure/market-structure-descriptive-confluence-surface";
import { buildMarketStructureScenarioInterpretationContext } from "../market-structure/market-structure-scenario-interpretation";
import {
  buildScenarioInterpretationSnapshot,
  buildScenarioMonitoringTimelineFromSnapshots,
} from "../market-structure/market-structure-scenario-monitoring";
import type { ScenarioMonitoringTimeline } from "../market-structure/market-structure-scenario-monitoring-types";

export interface BuildMslScenarioMonitoringResearchBatchInput {
  symbol: string;
  candles: readonly Candle[];
  startE: number;
  endE: number;
  step: number;
  swingConfig: SwingConfig;
  ltfTimeframeId?: string;
  htfTimeframeId?: string;
  horizonBars?: number;
  htfSourceTrack?: "DERIVED_1H_4H" | "NATIVE_HTF";
}

export interface MslScenarioMonitoringResearchBatchReport {
  schemaVersion: "1.0";
  ruleId: "MSL_SCENARIO_MONITORING_RESEARCH_BATCH_V1";
  symbol: string;
  evaluationRange: { startE: number; endE: number; step: number };
  snapshotCount: number;
  transitionCount: number;
  timeline: ScenarioMonitoringTimeline;
}

function evaluationIndices(startE: number, endE: number, step: number): number[] {
  const out: number[] = [];
  for (let e = startE; e <= endE; e += step) {
    out.push(e);
  }
  return out;
}

export function buildMslScenarioMonitoringResearchBatch(
  input: BuildMslScenarioMonitoringResearchBatchInput
): MslScenarioMonitoringResearchBatchReport {
  const ltfTimeframeId = input.ltfTimeframeId ?? "1H";
  const htfTimeframeId = input.htfTimeframeId ?? "4H";
  const horizonBars = input.horizonBars ?? 24;
  const htfSourceTrack = input.htfSourceTrack ?? "DERIVED_1H_4H";

  const indices = evaluationIndices(input.startE, input.endE, input.step);
  if (indices.length === 0) {
    throw new Error("MSL-17 research batch requires at least one evaluation index");
  }

  const snapshots = indices.map((E) => {
    const surface = buildMarketStructureDescriptiveConfluenceSurfaceContext({
      timeframeInputs: [{ timeframeId: ltfTimeframeId, candles: [...input.candles], evaluationBarIndex: E }],
      ltfTimeframeId,
      htfTimeframeId,
      horizonBars,
      swingConfig: input.swingConfig,
      htfSourceTrack,
    });
    const interpretation = buildMarketStructureScenarioInterpretationContext({ surface });
    return buildScenarioInterpretationSnapshot({
      interpretation,
      evaluationBarIndex: E,
      symbol: input.symbol,
    });
  });

  const timeline = buildScenarioMonitoringTimelineFromSnapshots({
    snapshots,
    symbol: input.symbol,
  });

  return {
    schemaVersion: "1.0",
    ruleId: "MSL_SCENARIO_MONITORING_RESEARCH_BATCH_V1",
    symbol: input.symbol,
    evaluationRange: { startE: input.startE, endE: input.endE, step: input.step },
    snapshotCount: snapshots.length,
    transitionCount: timeline.transitions.length,
    timeline,
  };
}
