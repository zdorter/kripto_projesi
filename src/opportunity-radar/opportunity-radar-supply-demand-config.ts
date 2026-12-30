/**
 * Supply/Demand V1 configuration (descriptive chart context only).
 */
export const OPPORTUNITY_RADAR_SD_V1 = {
  minDisplacementAtr: 0.5,
  mitigationRule: "FIRST_CLOSE_TOUCH" as const,
  /** Phase 4 research p95 (~233). Override here; set null to disable EXPIRED. */
  expireUntouchedBars: 233 as number | null,
  maxVisibleDemandZones: 3,
  maxVisibleSupplyZones: 3,
  /** TF-relative strength uses causal quartiles on same symbol+TF series when enough samples. */
  strengthMinSamplesForTfQuartiles: 12,
} as const;
