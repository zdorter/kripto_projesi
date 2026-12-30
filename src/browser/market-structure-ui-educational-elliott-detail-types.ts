export const MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_DETAIL_SCHEMA_VERSION =
  "MSL-47_EDUCATIONAL_ELLIOTT_DETAIL_V1" as const;

export interface EducationalElliottDetailSegmentRow {
  wave: string;
  waveType: string;
  scenario: "PRIMARY" | "ALTERNATIVE";
  timeframeId: string;
  startBarIndex: number;
  endBarIndex: number;
  startTimeUtc: string | null;
  endTimeUtc: string | null;
  startPrice: number;
  endPrice: number;
  priceChange: number;
  priceChangePct: number | null;
  status: string;
  confidenceStatus: string;
}

export interface EducationalFibAnchorProvenance {
  source: string;
  direction: "UP" | "DOWN";
  startBarIndex: number;
  endBarIndex: number;
  startPrice: number;
  endPrice: number;
  provenanceCategory:
    | "MAJOR_OVERLAY"
    | "CHART_OVERLAY_SPINE"
    | "OTHER";
}

export interface EducationalElliottDetailTimeframeSlice {
  chartTimeframeId: string;
  availability: "ANSWERABLE" | "NOT_AVAILABLE";
  primarySegments: readonly EducationalElliottDetailSegmentRow[];
  alternativeSegments: readonly EducationalElliottDetailSegmentRow[];
  alternativeEstablished: boolean;
  fibAnchor: EducationalFibAnchorProvenance | null;
  fibRetracementRatios: readonly number[];
  fibExtensionRatios: readonly number[];
  fibDirectionValid: boolean | null;
}

export interface EducationalElliottDetailReport {
  schemaVersion: typeof MARKET_STRUCTURE_EDUCATIONAL_ELLIOTT_DETAIL_SCHEMA_VERSION;
  fetchedAt: string;
  symbol: string;
  evaluationBarIndex: number;
  canvasElliottVisible: false;
  canvasFibVisible: boolean;
  slices: readonly EducationalElliottDetailTimeframeSlice[];
  sameBarCollisionPairsResolved: readonly string[];
  structureLevelsVisible: boolean;
  frozenBtcResearchChecksum: string;
  finalDecision:
    | "EDUCATIONAL_ELLIOTT_DETAIL_READY"
    | "NEEDS_PRESENTATION_TUNING"
    | "NEEDS_DATA_INVESTIGATION";
  newMslLayerRequired: false;
}
