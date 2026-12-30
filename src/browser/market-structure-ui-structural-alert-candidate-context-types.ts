export interface MarketStructureUiStructuralAlertCandidateContextPanel {
  disclaimer: string;
  researchBanner: string;
  state: string;
  isCandidate: boolean;
  priority: string;
  alertType: string;
  summary: string;
  whyLines: readonly string[];
  whatChanged: readonly { field: string; previous: string; current: string }[];
  reviewTargets: readonly string[];
  currentHtf: string;
  currentLtf: string;
  currentPrimary: string;
  currentAlternative: string;
  planningSide: string;
  planningStatus: string;
  structuralCondition: string;
  fingerprint: string;
  suppressed: boolean;
  suppressionReason: string;
  notificationTitle: string;
  importantNote: string;
}
