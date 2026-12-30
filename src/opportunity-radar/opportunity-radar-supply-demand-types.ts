import type { OpportunityRadarSymbol, OpportunityRadarTimeframeId } from "./opportunity-radar-types";

export const OPPORTUNITY_RADAR_SD_SCHEMA_VERSION = "1.0" as const;

export type SupplyDemandSourceFamily = "PIVOT_STRUCTURE" | "IMPULSE_ORIGIN";

export type SupplyDemandZoneType = "DEMAND" | "SUPPLY";

export type SupplyDemandBosState = "PRE_BOS" | "BOS_CONFIRMED";

export type SupplyDemandStrengthLevel =
  | "D1_WEAK"
  | "D2_MODERATE"
  | "D3_STRONG"
  | "D4_VERY_STRONG";

export type SupplyDemandLifecycleState =
  | "CREATED"
  | "ACTIVE"
  | "TOUCHED"
  | "MITIGATED"
  | "BROKEN"
  | "EXPIRED";

export type SupplyDemandCrossSourceRelation = "NONE" | "CROSS_SOURCE_RELATED";

export interface SupplyDemandStrengthMetrics {
  displacementATR: number;
  bodyATR: number;
  bodyRatio: number;
  consecutiveCandles: number;
  duration: number;
  originToExtremeATR: number;
}

export interface SupplyDemandCandidateFlags {
  wickTouch: boolean;
  closeTouch: boolean;
  wickOnlyViolation: boolean;
}

/** Descriptive S/D context — not a signal, alert, or score. */
export interface SupplyDemandCandidate {
  schemaVersion: typeof OPPORTUNITY_RADAR_SD_SCHEMA_VERSION;
  candidateId: string;
  identityKey: string;
  symbol: OpportunityRadarSymbol;
  timeframeId: OpportunityRadarTimeframeId;
  sourceFamily: SupplyDemandSourceFamily;
  type: SupplyDemandZoneType;
  originIndex: number;
  originTimestamp: string;
  createdAtBar: number;
  zoneUpper: number;
  zoneLower: number;
  zoneWidthATR: number;
  bosStateAtCreation: SupplyDemandBosState;
  bosStateResolved: SupplyDemandBosState;
  bosStateResolvedBar: number | null;
  strengthMetrics: SupplyDemandStrengthMetrics;
  strengthLevel: SupplyDemandStrengthLevel;
  strengthLevelTf: SupplyDemandStrengthLevel;
  strengthClassifierNote: string | null;
  lifecycleState: SupplyDemandLifecycleState;
  flags: SupplyDemandCandidateFlags;
  crossSourceRelation: SupplyDemandCrossSourceRelation;
  relatedCandidateIds: string[];
  createdAtUtc: string;
  updatedAtUtc: string;
}
