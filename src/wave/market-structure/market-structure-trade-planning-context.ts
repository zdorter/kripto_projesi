import { normalizeTimeframeId } from "./market-structure-bar-timestamp";
import type { ConfluenceSurfaceTimeframeSurface } from "./market-structure-descriptive-confluence-surface-types";
import type {
  BuildMarketStructureTradePlanningContextInput,
  CandidatePlanningReference,
  PlanningSide,
  PotentialReactionReference,
  RiskRewardRow,
  RiskRewardSection,
  ScenarioPlanningLeg,
  StructuralConditionReference,
  StructuralInvalidationCandidate,
  StructuralInvalidationPlanningView,
  StructuralPriceReference,
  TradePlanningMarketContextSection,
  TradePlanningStatus,
  MarketStructureTradePlanningContext,
} from "./market-structure-trade-planning-context-types";
import {
  MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_SCHEMA_VERSION,
} from "./market-structure-trade-planning-context-types";
import type { MarketStructureScenarioInterpretation } from "./market-structure-scenario-interpretation-types";
import type { ScenarioRequiredTransitionCode } from "./market-structure-scenario-interpretation-types";
import type { MarketStructureMarketLocationContext } from "./market-structure-market-location-types";
import {
  assertNoForbiddenTradePlanningContextKeys,
  assertNoForbiddenTradePlanningContextTokens,
} from "./market-structure-trade-planning-context-forbidden";

const EVIDENCE_BULLISH = "LTF_BULLISH_STRUCTURE_TRANSITION_OBSERVED";
const EVIDENCE_BEARISH = "LTF_BEARISH_STRUCTURE_TRANSITION_OBSERVED";

export {
  MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_RULE_ID,
  MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_SCHEMA_VERSION,
} from "./market-structure-trade-planning-context-types";

function planningSideFromFamily(family: string | null | undefined): PlanningSide {
  switch (family) {
    case "BULLISH_CONTINUATION":
      return "BULLISH_CONTEXT";
    case "BEARISH_CONTINUATION":
      return "BEARISH_CONTEXT";
    case "BULLISH_REVERSAL":
      return "BULLISH_REVERSAL_CONTEXT";
    case "BEARISH_REVERSAL":
      return "BEARISH_REVERSAL_CONTEXT";
    default:
      return "UNRESOLVED";
  }
}

function transitionLabel(code: ScenarioRequiredTransitionCode): string {
  switch (code) {
    case "LTF_BULLISH_STRUCTURE_TRANSITION":
      return "LTF bullish structure transition";
    case "LTF_BEARISH_STRUCTURE_TRANSITION":
      return "LTF bearish structure transition";
    case "NONE":
      return "No required structural condition";
    default:
      return code;
  }
}

function primaryRequiredTransition(
  scenario: MarketStructureScenarioInterpretation | null
): ScenarioRequiredTransitionCode {
  if (!scenario) {
    return "NONE";
  }
  const req = scenario.requiredTransitions.filter((c) => c !== "NONE");
  return req[0] ?? "NONE";
}

function structuralCondition(
  scenario: MarketStructureScenarioInterpretation | null
): StructuralConditionReference {
  const code = primaryRequiredTransition(scenario);
  if (code === "NONE" || !scenario) {
    return {
      code: "NONE",
      descriptiveLabel: transitionLabel("NONE"),
      status: "NOT_ESTABLISHED",
      source: "MSL16_REQUIRED_TRANSITION",
    };
  }
  const ev = scenario.observedEvidence;
  const observed =
    (code === "LTF_BULLISH_STRUCTURE_TRANSITION" && ev.includes(EVIDENCE_BULLISH)) ||
    (code === "LTF_BEARISH_STRUCTURE_TRANSITION" && ev.includes(EVIDENCE_BEARISH));
  return {
    code,
    descriptiveLabel: transitionLabel(code),
    status: observed ? "OBSERVED" : "NOT_OBSERVED",
    source: "MSL16_REQUIRED_TRANSITION",
  };
}

function invalidationCandidatesFromLocation(
  loc: MarketStructureMarketLocationContext | null | undefined,
  side: "PROTECTED_HIGH" | "PROTECTED_LOW"
): StructuralInvalidationCandidate[] {
  if (!loc) {
    return [];
  }
  const legs = [loc.htfLeg, loc.ltfLeg].filter(Boolean);
  const out: StructuralInvalidationCandidate[] = [];
  for (const leg of legs) {
    for (const r of leg!.referenceLevels) {
      if (r.kind === side || (side === "PROTECTED_HIGH" && r.kind === "PROTECTED_HIGH") || (side === "PROTECTED_LOW" && r.kind === "PROTECTED_LOW")) {
        out.push({
          kind: r.kind,
          price: r.price,
          pivotIndex: r.pivotIndex,
          status: r.status,
          descriptiveNote: r.descriptiveNote,
        });
      }
    }
    if (side === "PROTECTED_HIGH" && leg!.protectedHighCandidateCount > 1) {
      for (const r of leg!.referenceLevels.filter((x) => x.kind === "PROTECTED_HIGH")) {
        if (!out.some((o) => o.pivotIndex === r.pivotIndex && o.price === r.price)) {
          out.push({
            kind: r.kind,
            price: r.price,
            pivotIndex: r.pivotIndex,
            status: r.status,
            descriptiveNote: r.descriptiveNote,
          });
        }
      }
    }
    if (side === "PROTECTED_LOW" && leg!.protectedLowCandidateCount > 1) {
      for (const r of leg!.referenceLevels.filter((x) => x.kind === "PROTECTED_LOW")) {
        if (!out.some((o) => o.pivotIndex === r.pivotIndex && o.price === r.price)) {
          out.push({
            kind: r.kind,
            price: r.price,
            pivotIndex: r.pivotIndex,
            status: r.status,
            descriptiveNote: r.descriptiveNote,
          });
        }
      }
    }
  }
  return out.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
}

function structuralInvalidationView(
  scenario: MarketStructureScenarioInterpretation | null,
  loc: MarketStructureMarketLocationContext | null | undefined
): StructuralInvalidationPlanningView {
  const inv = scenario?.structuralInvalidation;
  if (!inv) {
    return {
      status: "NOT_ESTABLISHED",
      side: "NONE",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: 0,
      descriptiveNote: "Structural invalidation reference unavailable.",
      candidates: [],
    };
  }
  const side = inv.side;
  const candidates =
    inv.status === "AMBIGUOUS"
      ? invalidationCandidatesFromLocation(loc, side === "PROTECTED_HIGH" ? "PROTECTED_HIGH" : "PROTECTED_LOW")
      : inv.referencePrice != null
        ? [
            {
              kind: side,
              price: inv.referencePrice,
              pivotIndex: inv.pivotIndex,
              status: inv.status,
              descriptiveNote: inv.descriptiveNote,
            },
          ]
        : invalidationCandidatesFromLocation(
            loc,
            side === "PROTECTED_HIGH" ? "PROTECTED_HIGH" : "PROTECTED_LOW"
          );
  return {
    status: inv.status,
    side: inv.side,
    referencePrice: inv.status === "SINGLE_REFERENCE" ? inv.referencePrice : null,
    pivotIndex: inv.status === "SINGLE_REFERENCE" ? inv.pivotIndex : null,
    candidateCount: inv.candidateCount,
    descriptiveNote: inv.descriptiveNote,
    candidates,
  };
}

function collectStructuralPriceReferences(
  loc: MarketStructureMarketLocationContext | null | undefined,
  surface: BuildMarketStructureTradePlanningContextInput["structureSurface"],
  ltfId: string
): StructuralPriceReference[] {
  const refs: StructuralPriceReference[] = [];
  if (loc) {
    for (const leg of [loc.htfLeg, loc.ltfLeg]) {
      if (!leg) continue;
      for (const r of leg.referenceLevels) {
        refs.push({
          kind: r.kind.replace(/_/g, " "),
          price: r.price,
          pivotIndex: r.pivotIndex,
          source: r.source,
          descriptiveNote: r.descriptiveNote,
        });
      }
    }
  }
  const ltf = findTf(surface, ltfId);
  if (ltf) {
    for (const ph of ltf.protected.protectedHighs) {
      refs.push({
        kind: "PROTECTED HIGH",
        price: ph.price,
        pivotIndex: ph.pivotIndex,
        source: "MSL-9F_PROTECTED",
        descriptiveNote: `Protected high candidate · ${ph.statusAtE}`,
      });
    }
    for (const pl of ltf.protected.protectedLows) {
      refs.push({
        kind: "PROTECTED LOW",
        price: pl.price,
        pivotIndex: pl.pivotIndex,
        source: "MSL-9F_PROTECTED",
        descriptiveNote: `Protected low candidate · ${pl.statusAtE}`,
      });
    }
  }
  const seen = new Set<string>();
  return refs.filter((r) => {
    const k = `${r.kind}:${r.pivotIndex}:${r.price}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return r.price != null && Number.isFinite(r.price);
  });
}

function findTf(
  surface: BuildMarketStructureTradePlanningContextInput["structureSurface"],
  tf: string
): ConfluenceSurfaceTimeframeSurface | null {
  if (!surface) return null;
  const want = normalizeTimeframeId(tf);
  return surface.timeframeSurfaces.find((s) => normalizeTimeframeId(s.timeframeId) === want) ?? null;
}

function collectPotentialReactions(
  loc: MarketStructureMarketLocationContext | null | undefined,
  surface: BuildMarketStructureTradePlanningContextInput["structureSurface"],
  ltfId: string,
  decisionLiquidityNote: string
): PotentialReactionReference[] {
  const refs: PotentialReactionReference[] = [];
  let idx = 0;
  const push = (kind: string, price: number | null, pivot: number | null, source: string, note: string) => {
    if (price == null || !Number.isFinite(price)) return;
    refs.push({
      referenceId: `reaction:${idx++}`,
      kind,
      price,
      pivotIndex: pivot,
      source,
      descriptiveNote: note,
    });
  };
  if (loc) {
    for (const leg of [loc.htfLeg, loc.ltfLeg]) {
      if (!leg) continue;
      if (leg.latestConfirmedSh) {
        push("CONFIRMED SH", leg.latestConfirmedSh.price, leg.latestConfirmedSh.pivotIndex, leg.latestConfirmedSh.source, leg.latestConfirmedSh.descriptiveNote);
      }
      if (leg.latestConfirmedSl) {
        push("CONFIRMED SL", leg.latestConfirmedSl.price, leg.latestConfirmedSl.pivotIndex, leg.latestConfirmedSl.source, leg.latestConfirmedSl.descriptiveNote);
      }
      for (const r of leg.referenceLevels) {
        if (r.kind === "PROTECTED_HIGH" || r.kind === "PROTECTED_LOW") {
          push(r.kind.replace(/_/g, " "), r.price, r.pivotIndex, r.source, r.descriptiveNote);
        }
      }
    }
  }
  const ltf = findTf(surface, ltfId);
  if (ltf) {
    for (const b of ltf.liquidity.bslCandidates) {
      push("BSL CANDIDATE", b.price, b.sourcePivotIndex, "MSL-9F_LIQUIDITY", "Liquidity foundation BSL candidate (reference only).");
    }
    for (const s of ltf.liquidity.sslCandidates) {
      push("SSL CANDIDATE", s.price, s.sourcePivotIndex, "MSL-9F_LIQUIDITY", "Liquidity foundation SSL candidate (reference only).");
    }
  }
  if (decisionLiquidityNote) {
    refs.push({
      referenceId: `reaction:${idx++}`,
      kind: "LIQUIDITY CONTEXT",
      price: null,
      pivotIndex: null,
      source: "MSL16_LIQUIDITY",
      descriptiveNote: decisionLiquidityNote,
    });
  }
  return refs;
}

function buildPlanningLeg(
  role: "PRIMARY" | "ALTERNATIVE",
  scenario: MarketStructureScenarioInterpretation | null,
  loc: MarketStructureMarketLocationContext | null | undefined,
  surface: BuildMarketStructureTradePlanningContextInput["structureSurface"],
  ltfId: string,
  liquidityNote: string
): ScenarioPlanningLeg | null {
  if (!scenario) {
    return null;
  }
  const side = planningSideFromFamily(scenario.scenarioType);
  const structRefs = collectStructuralPriceReferences(loc, surface, ltfId);
  return {
    role,
    scenarioFamily: scenario.scenarioType,
    planningSide: side,
    structuralCondition: structuralCondition(scenario),
    structuralInvalidation: structuralInvalidationView(scenario, loc),
    structuralPriceReferences: structRefs,
    potentialReactionReferences: collectPotentialReactions(loc, surface, ltfId, role === "PRIMARY" ? liquidityNote : ""),
  };
}

function isBullishPlanning(side: PlanningSide): boolean {
  return side === "BULLISH_CONTEXT" || side === "BULLISH_REVERSAL_CONTEXT";
}

function isBearishPlanning(side: PlanningSide): boolean {
  return side === "BEARISH_CONTEXT" || side === "BEARISH_REVERSAL_CONTEXT";
}

function computeRiskReward(
  planningPrice: number | null,
  primarySide: PlanningSide,
  invalidation: StructuralInvalidationPlanningView,
  reactions: readonly PotentialReactionReference[]
): RiskRewardSection {
  if (planningPrice == null || !Number.isFinite(planningPrice)) {
    return { riskDistance: null, riskDistanceStatus: "NOT_ESTABLISHED", rows: [] };
  }
  if (invalidation.status !== "SINGLE_REFERENCE" || invalidation.referencePrice == null) {
    return { riskDistance: null, riskDistanceStatus: "NOT_ESTABLISHED", rows: [] };
  }
  const riskDistance = Math.abs(planningPrice - invalidation.referencePrice);
  const rows: RiskRewardRow[] = [];
  for (const t of reactions) {
    if (t.price == null || !Number.isFinite(t.price)) continue;
    let rewardDistance: number | null = null;
    if (isBullishPlanning(primarySide) && t.price > planningPrice) {
      rewardDistance = t.price - planningPrice;
    } else if (isBearishPlanning(primarySide) && t.price < planningPrice) {
      rewardDistance = planningPrice - t.price;
    } else if (primarySide === "UNRESOLVED") {
      rewardDistance = Math.abs(t.price - planningPrice);
    }
    if (rewardDistance == null || rewardDistance <= 0) continue;
    rows.push({
      targetReferenceId: t.referenceId,
      targetKind: t.kind,
      targetPrice: t.price,
      riskDistance,
      rewardDistance,
      ratio: riskDistance > 0 ? Number((rewardDistance / riskDistance).toFixed(4)) : null,
    });
  }
  rows.sort((a, b) => (a.targetReferenceId ?? "").localeCompare(b.targetReferenceId ?? ""));
  return {
    riskDistance,
    riskDistanceStatus: "ESTABLISHED",
    rows,
  };
}

function resolvePlanningStatus(
  primary: ScenarioPlanningLeg | null,
  reassessmentRequired: boolean,
  hasReferences: boolean
): TradePlanningStatus {
  if (reassessmentRequired) {
    return "REASSESSMENT_REQUIRED";
  }
  if (!primary) {
    return "NOT_ESTABLISHED";
  }
  if (primary.structuralInvalidation.status === "AMBIGUOUS") {
    return "STRUCTURAL_REFERENCE_AMBIGUOUS";
  }
  if (primary.structuralCondition.status === "OBSERVED") {
    return hasReferences ? "PLANNING_REFERENCES_AVAILABLE" : "STRUCTURAL_CONDITION_OBSERVED";
  }
  if (primary.structuralCondition.status === "NOT_OBSERVED") {
    return "STRUCTURAL_CONDITION_NOT_OBSERVED";
  }
  if (hasReferences) {
    return "PLANNING_REFERENCES_AVAILABLE";
  }
  return "CONTEXT_ONLY";
}

function candidatePlanningRef(evaluationPrice: number | null | undefined): CandidatePlanningReference {
  if (evaluationPrice != null && Number.isFinite(evaluationPrice)) {
    return {
      kind: "CURRENT_EVALUATION_PRICE",
      price: evaluationPrice,
      descriptiveNote: "Current evaluation price for manual planning reference only (not an executable order level).",
    };
  }
  return {
    kind: "NOT_ESTABLISHED",
    price: null,
    descriptiveNote: "Evaluation price was not supplied.",
  };
}

export function buildMarketStructureTradePlanningContext(
  input: BuildMarketStructureTradePlanningContextInput
): MarketStructureTradePlanningContext {
  if (!input.decisionContext) {
    throw new Error("decisionContext is required");
  }
  const dc = input.decisionContext;
  const ms = dc.marketState;
  const evalPrice =
    input.evaluationPrice != null && Number.isFinite(input.evaluationPrice)
      ? input.evaluationPrice
      : input.marketLocation?.evaluationPrice ?? null;

  const primaryScenario =
    input.scenarioInterpretation?.primaryScenario ?? dc.primary.scenario ?? null;
  const alternativeScenario =
    input.scenarioInterpretation?.alternativeScenario ?? dc.alternative.scenario ?? null;

  const ltfId = ms.ltfTimeframeId;
  const liquidityNote = dc.liquidity.descriptiveNote;

  const primaryPlanning = buildPlanningLeg(
    "PRIMARY",
    primaryScenario,
    input.marketLocation,
    input.structureSurface,
    ltfId,
    liquidityNote
  );
  const alternativePlanning = buildPlanningLeg(
    "ALTERNATIVE",
    alternativeScenario,
    input.marketLocation,
    input.structureSurface,
    ltfId,
    ""
  );

  const structuralPriceReferences = primaryPlanning?.structuralPriceReferences ?? [];
  const potentialReactionReferences = primaryPlanning?.potentialReactionReferences ?? [];

  const reassessmentRequired = input.contextTransition?.reassessment.required === true;
  const reassessmentReason =
    input.contextTransition?.reassessment.reason ??
    "No context transition reassessment signal.";

  const planningStatus = resolvePlanningStatus(
    primaryPlanning,
    reassessmentRequired,
    structuralPriceReferences.length > 0 || potentialReactionReferences.some((r) => r.price != null)
  );

  const marketContext: TradePlanningMarketContextSection = {
    evaluationPrice: evalPrice,
    htfTimeframeId: ms.htfTimeframeId,
    ltfTimeframeId: ms.ltfTimeframeId,
    htfTrend: ms.htfTrend,
    ltfTrend: ms.ltfTrend,
    structureAlignment: ms.structureAlignment,
    primaryScenarioFamily: ms.primaryScenarioFamily,
    alternativeScenarioFamily: ms.alternativeScenarioFamily,
    marketLocation:
      dc.marketLocationSection.ltfClassification ?? dc.marketLocationSection.htfClassification,
    contextTransitionState: input.contextTransition?.state ?? null,
  };

  const candidatePlanningReference = candidatePlanningRef(evalPrice);
  const primarySide = primaryPlanning?.planningSide ?? "UNRESOLVED";
  const riskReward = computeRiskReward(
    candidatePlanningReference.price,
    primarySide,
    primaryPlanning?.structuralInvalidation ?? {
      status: "NOT_ESTABLISHED",
      side: "NONE",
      referencePrice: null,
      pivotIndex: null,
      candidateCount: 0,
      descriptiveNote: "",
      candidates: [],
    },
    potentialReactionReferences
  );

  const unresolved: { code: string; message: string }[] = [];
  if (candidatePlanningReference.kind === "NOT_ESTABLISHED") {
    unresolved.push({
      code: "EVALUATION_PRICE_NOT_ESTABLISHED",
      message: "Planning reference price requires evaluation price input.",
    });
  }
  for (const u of dc.unresolved) {
    unresolved.push({ code: u.code, message: u.message });
  }
  unresolved.sort((a, b) => a.code.localeCompare(b.code));

  const ctx: MarketStructureTradePlanningContext = {
    schemaVersion: MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_SCHEMA_VERSION,
    ruleId: MARKET_STRUCTURE_TRADE_PLANNING_CONTEXT_RULE_ID,
    marketContext,
    primaryPlanning,
    alternativePlanning,
    candidatePlanningReference,
    structuralPriceReferences,
    potentialReactionReferences,
    riskReward,
    planningStatus,
    reassessment: {
      required: reassessmentRequired,
      reason: reassessmentReason,
      source: reassessmentRequired ? "MSL20_CONTEXT_TRANSITION" : "NONE",
    },
    limitations: [
      "Trade planning context is descriptive research output only — not a trading signal or automated execution.",
      ...dc.limitations,
    ],
    researchFlags: ["RESEARCH_ONLY", "PLANNING_CONTEXT_ONLY", ...dc.researchFlags],
    unresolved,
  };

  assertNoForbiddenTradePlanningContextKeys(ctx);
  assertNoForbiddenTradePlanningContextTokens(JSON.stringify(ctx));
  return ctx;
}
