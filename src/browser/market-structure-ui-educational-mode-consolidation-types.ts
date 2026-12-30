export interface UiEducationalMasterModes {
  structure: boolean;
  educationalReading: boolean;
  elliottFibonacci: boolean;
  advancedResearch: boolean;
}

export const UI_MASTER_MODE_STRUCTURE_LEGACY_IDS = [
  "msl-vis-structure",
  "msl-vis-break",
  "msl-vis-htf",
  "msl-edu-structure-overlay",
  "msl-edu-major-structure",
  "msl-edu-mtf-master",
  "msl-edu-mtf-htf",
  "msl-edu-mtf-ltf",
  "msl-edu-mtf-labels",
  "msl-edu-mtf-protected",
  "msl-edu-mtf-major",
  "msl-edu-mtf-bos-choch",
  "msl-edu-mtf-location",
] as const;

export const UI_MASTER_MODE_READING_LEGACY_IDS = [
  "msl-edu-reading-mode",
  "msl-edu-annotations",
  "msl-edu-ann-structure",
  "msl-edu-ann-htf-ltf",
  "msl-edu-ann-location",
  "msl-edu-ann-timeline",
] as const;

export const UI_MASTER_MODE_EFI_LEGACY_IDS = [
  "msl-edu-elliott-fib",
  "msl-edu-ef-fib",
  "msl-edu-ef-elliott",
  "msl-edu-ef-elliott-labels",
  "msl-edu-ef-fib-levels",
  "msl-edu-ef-anchor",
  "msl-edu-ef-notes",
] as const;
