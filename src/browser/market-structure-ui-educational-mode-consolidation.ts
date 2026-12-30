import type { UiEducationalMasterModes } from "./market-structure-ui-educational-mode-consolidation-types";
import {
  UI_MASTER_MODE_EFI_LEGACY_IDS,
  UI_MASTER_MODE_READING_LEGACY_IDS,
  UI_MASTER_MODE_STRUCTURE_LEGACY_IDS,
} from "./market-structure-ui-educational-mode-consolidation-types";
import { DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES } from "./market-structure-ui-final-educational-ux-types";

export { DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES } from "./market-structure-ui-final-educational-ux-types";

export const UI_MASTER_TOGGLE_IDS = {
  structure: "msl-ui-mode-structure",
  educationalReading: "msl-ui-mode-reading",
  elliottFibonacci: "msl-ui-mode-efi",
  advancedResearch: "msl-ui-mode-advanced",
} as const;

export const UI_ADVANCED_TOGGLES_DETAILS_ID = "msl-ui-advanced-research";

/** Preset legacy checkbox states from master modes (compose-only; no MSL rebuild). */
export function resolveLegacyCheckboxPresetFromMasterModes(
  modes: UiEducationalMasterModes
): Record<string, boolean> {
  const preset: Record<string, boolean> = {};

  if (modes.structure) {
    preset["msl-vis-structure"] = true;
    preset["msl-vis-break"] = true;
    preset["msl-vis-htf"] = true;
    preset["msl-edu-structure-overlay"] = true;
    preset["msl-edu-major-structure"] = true;
    preset["msl-edu-mtf-master"] = true;
    preset["msl-edu-mtf-htf"] = true;
    preset["msl-edu-mtf-ltf"] = true;
    preset["msl-edu-mtf-labels"] = true;
    preset["msl-edu-mtf-protected"] = true;
    preset["msl-edu-mtf-major"] = true;
    preset["msl-edu-mtf-bos-choch"] = true;
    preset["msl-edu-mtf-location"] = true;
    preset["msl-edu-mtf-scenario"] = false;
    preset["msl-edu-mtf-transition"] = false;
    preset["msl-edu-mtf-review"] = false;
    preset["msl-edu-mtf-planning"] = false;
    preset["msl-edu-mtf-fib"] = false;
    preset["msl-edu-mtf-elliott"] = false;
  } else {
    for (const id of UI_MASTER_MODE_STRUCTURE_LEGACY_IDS) {
      preset[id] = false;
    }
  }

  preset["msl-edu-reading-mode"] = modes.educationalReading;
  if (modes.educationalReading) {
    preset["msl-edu-annotations"] = true;
    preset["msl-edu-ann-structure"] = true;
    preset["msl-edu-ann-htf-ltf"] = true;
    preset["msl-edu-ann-location"] = true;
    preset["msl-edu-ann-timeline"] = true;
  } else {
    for (const id of UI_MASTER_MODE_READING_LEGACY_IDS) {
      if (id !== "msl-edu-reading-mode") {
        preset[id] = false;
      }
    }
    if (!modes.advancedResearch) {
      preset["msl-edu-annotations"] = false;
    }
  }

  if (modes.elliottFibonacci) {
    for (const id of UI_MASTER_MODE_EFI_LEGACY_IDS) {
      preset[id] = true;
    }
  } else {
    for (const id of UI_MASTER_MODE_EFI_LEGACY_IDS) {
      preset[id] = false;
    }
  }

  if (modes.advancedResearch) {
    preset["msl-education-mode"] = true;
  }

  return preset;
}

export function readEducationalMasterModesFromDom(): UiEducationalMasterModes {
  if (typeof document === "undefined") {
    return { ...DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES };
  }
  const chk = (id: string) =>
    (document.getElementById(id) as HTMLInputElement | null)?.checked === true;
  return {
    structure: chk(UI_MASTER_TOGGLE_IDS.structure),
    educationalReading: chk(UI_MASTER_TOGGLE_IDS.educationalReading),
    elliottFibonacci: chk(UI_MASTER_TOGGLE_IDS.elliottFibonacci),
    advancedResearch: chk(UI_MASTER_TOGGLE_IDS.advancedResearch),
  };
}

export function applyMasterModesToLegacyCheckboxes(modes: UiEducationalMasterModes): void {
  if (typeof document === "undefined") {
    return;
  }
  const preset = resolveLegacyCheckboxPresetFromMasterModes(modes);
  for (const [id, checked] of Object.entries(preset)) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) {
      el.checked = checked;
    }
  }
  const details = document.getElementById(UI_ADVANCED_TOGGLES_DETAILS_ID) as HTMLDetailsElement | null;
  if (details) {
    details.open = modes.advancedResearch;
    details.style.display = modes.advancedResearch ? "" : "none";
  }
  const debugSection = document.getElementById("debug-section") as HTMLDetailsElement | null;
  if (debugSection) {
    debugSection.style.display = modes.advancedResearch ? "" : "none";
  }
  const replay = document.getElementById("replay-relations-toggle")?.closest("label");
  if (replay instanceof HTMLElement) {
    replay.style.display = modes.advancedResearch ? "" : "none";
  }
  const mtfDetails = document.getElementById("msl-edu-mtf-details") as HTMLDetailsElement | null;
  if (mtfDetails) {
    mtfDetails.style.display = modes.advancedResearch ? "" : "none";
  }
}

export function applyDailyEducationalUxDefaultMasterModes(): void {
  if (typeof document === "undefined") {
    return;
  }
  const modes = DAILY_EDUCATIONAL_UX_DEFAULT_MASTER_MODES;
  for (const [key, id] of Object.entries(UI_MASTER_TOGGLE_IDS)) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (el) {
      el.checked = modes[key as keyof UiEducationalMasterModes];
    }
  }
  applyMasterModesToLegacyCheckboxes(modes);
}

export function bindEducationalUiMasterModes(onChange: () => void): void {
  if (typeof document === "undefined") {
    return;
  }
  const handler = () => {
    const modes = readEducationalMasterModesFromDom();
    applyMasterModesToLegacyCheckboxes(modes);
    onChange();
  };
  for (const id of Object.values(UI_MASTER_TOGGLE_IDS)) {
    document.getElementById(id)?.addEventListener("change", handler);
  }
  applyDailyEducationalUxDefaultMasterModes();
}

export function masterModesControlLegacyToggles(): boolean {
  return typeof document !== "undefined" && document.getElementById(UI_MASTER_TOGGLE_IDS.structure) != null;
}
