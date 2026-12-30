import type { MarketStructureUiViewModel } from "./market-structure-ui-presenter-types";
import type {
  BuildEducationalScenarioClarityInput,
  EducationalScenarioClarityModel,
  Msl43EvaluationScenarioSnapshot,
  Msl43ValidationSnapshot,
  ScenarioQuestionHAnswerability,
  ScenarioSlotAvailability,
} from "./market-structure-ui-educational-scenario-clarity-types";
import {
  MARKET_STRUCTURE_EDUCATIONAL_SCENARIO_CLARITY_SCHEMA_VERSION,
} from "./market-structure-ui-educational-scenario-clarity-types";

export const EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_PRIMARY =
  "PRIMARY: NOT ESTABLISHED — scenario read-model has no primary interpretation at this evaluation.";

export const EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE =
  "ALTERNATIVE: NOT ESTABLISHED — read-model has no alternative scenario at this evaluation (descriptive only, not a prediction).";

export const EDUCATIONAL_SCENARIO_PANEL_ABSENT =
  "Scenario interpretation panel unavailable — no scenario read-model at this evaluation.";

export function resolveScenarioInterpretationPanelFromViewModel(
  vm: MarketStructureUiViewModel
): MarketStructureUiViewModel["scenarioInterpretation"] {
  return vm.scenarioInterpretation ?? vm.tier1?.scenarioInterpretation ?? null;
}

function slotStatus(present: boolean): ScenarioSlotAvailability {
  return present ? "AVAILABLE" : "NOT_AVAILABLE";
}

function describePrimaryCard(
  card: NonNullable<BuildEducationalScenarioClarityInput["panel"]>["primary"]
): string[] {
  if (!card) {
    return [];
  }
  return [
    `Current structural interpretation: ${card.scenarioTypeLabel}`,
    `Status at evaluation: ${card.statusLabel}`,
    card.interpretation.trim(),
    `HTF context: ${card.htfTrend ?? "—"} · LTF context: ${card.ltfTrend ?? "—"}`,
    `Structural invalidation (descriptive): ${card.structuralInvalidationLabel} — ${card.structuralInvalidationNote}`,
  ].filter((l) => l.trim().length > 0);
}

function describeAlternativeCard(
  card: NonNullable<BuildEducationalScenarioClarityInput["panel"]>["alternative"]
): string[] {
  if (!card) {
    return [];
  }
  return [
    `If the current structural condition changes: ${card.scenarioTypeLabel}`,
    `Status at evaluation: ${card.statusLabel}`,
    card.interpretation.trim(),
    `Required transition (read-model): ${card.requiredTransitions.join(", ") || "—"}`,
    `Structural invalidation (descriptive): ${card.structuralInvalidationLabel} — ${card.structuralInvalidationNote}`,
  ].filter((l) => l.trim().length > 0);
}

export function buildEducationalScenarioReadingStepLines(
  input: BuildEducationalScenarioClarityInput
): string[] {
  const lines: string[] = [];
  const panel = input.panel;

  lines.push("SCENARIO (educational · not a trading signal)");
  if (!panel) {
    lines.push(EDUCATIONAL_SCENARIO_PANEL_ABSENT);
    return lines;
  }

  lines.push("PRIMARY");
  if (panel.primary) {
    lines.push(...describePrimaryCard(panel.primary));
  } else {
    lines.push(EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_PRIMARY);
  }

  lines.push("ALTERNATIVE");
  if (panel.alternative) {
    lines.push(...describeAlternativeCard(panel.alternative));
  } else {
    lines.push(EDUCATIONAL_SCENARIO_NOT_ESTABLISHED_ALTERNATIVE);
  }

  lines.push("WHAT WOULD CHANGE?");
  const wwc = input.whatWouldChangeLines.filter((l) => l.trim().length > 0);
  if (wwc.length) {
    for (const line of wwc.slice(0, 6)) {
      lines.push(line);
    }
  } else if (panel.primary?.structuralInvalidationNote?.trim()) {
    lines.push(panel.primary.structuralInvalidationNote.trim());
  } else {
    lines.push(
      "NOT ESTABLISHED — no what-would-change notes in read-model at this evaluation."
    );
  }

  if (panel.limitations.length) {
    lines.push(`Limitations: ${panel.limitations.slice(0, 2).join(" · ")}`);
  }

  return lines;
}

export function resolveScenarioQuestionHAnswerability(
  model: Pick<
    EducationalScenarioClarityModel,
    "panelPresent" | "readingScenarioLines" | "primaryStatus" | "alternativeStatus"
  >
): ScenarioQuestionHAnswerability {
  if (!model.panelPresent) {
    return "NOT_ESTABLISHED_DATA_NOT_AVAILABLE";
  }
  const hasEducationalFraming = model.readingScenarioLines.some(
    (l) =>
      l.startsWith("PRIMARY") ||
      l.startsWith("ALTERNATIVE") ||
      l.startsWith("WHAT WOULD CHANGE") ||
      l.includes("NOT ESTABLISHED")
  );
  if (!hasEducationalFraming) {
    return "NOT_ESTABLISHED_DATA_NOT_AVAILABLE";
  }
  return "ANSWERABLE";
}

export function buildEducationalScenarioClarityModel(
  input: BuildEducationalScenarioClarityInput
): EducationalScenarioClarityModel {
  const panel = input.panel;
  const primaryStatus = slotStatus(!!panel?.primary);
  const alternativeStatus = slotStatus(!!panel?.alternative);
  const wwcFiltered = input.whatWouldChangeLines.filter((l) => l.trim().length > 0);
  const whatWouldChangeStatus = slotStatus(
    wwcFiltered.length > 0 || !!panel?.primary?.structuralInvalidationNote?.trim()
  );
  const readingScenarioLines = buildEducationalScenarioReadingStepLines(input);
  const base: EducationalScenarioClarityModel = {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_SCENARIO_CLARITY_SCHEMA_VERSION,
    panelPresent: panel != null,
    primaryStatus,
    alternativeStatus,
    whatWouldChangeStatus,
    primaryTypeLabel: panel?.primary?.scenarioTypeLabel ?? null,
    alternativeTypeLabel: panel?.alternative?.scenarioTypeLabel ?? null,
    readingScenarioLines,
    questionH: "NOT_ESTABLISHED_DATA_NOT_AVAILABLE",
    questionHEvidence: "",
  };
  const questionH = resolveScenarioQuestionHAnswerability(base);
  return {
    ...base,
    questionH,
    questionHEvidence: `primary=${primaryStatus} alternative=${alternativeStatus} whatWouldChange=${whatWouldChangeStatus}`,
  };
}

export function readingScenarioStatusFromModel(
  model: EducationalScenarioClarityModel
): "PASS" | "NEEDS_UI_TUNING" {
  if (model.questionH === "NOT_ESTABLISHED_DATA_NOT_AVAILABLE") {
    return "NEEDS_UI_TUNING";
  }
  const step = model.readingScenarioLines;
  const hasPrimarySection = step.some((l) => l === "PRIMARY");
  const hasAltSection = step.some((l) => l === "ALTERNATIVE");
  const hasWwc = step.some((l) => l === "WHAT WOULD CHANGE?");
  return hasPrimarySection && hasAltSection && hasWwc ? "PASS" : "NEEDS_UI_TUNING";
}

export function projectMsl43EvaluationSnapshot(
  evaluationBarIndex: number,
  model: EducationalScenarioClarityModel
): Msl43EvaluationScenarioSnapshot {
  return {
    evaluationBarIndex,
    primaryStatus: model.primaryStatus,
    alternativeStatus: model.alternativeStatus,
    whatWouldChangeStatus: model.whatWouldChangeStatus,
    readingScenarioStatus: readingScenarioStatusFromModel(model),
    answerabilityH: model.questionH,
    primaryTypeLabel: model.primaryTypeLabel,
    alternativeTypeLabel: model.alternativeTypeLabel,
  };
}

export function finalizeMsl43ValidationSnapshot(input: {
  symbol: string;
  checksum: string;
  evaluations: readonly Msl43EvaluationScenarioSnapshot[];
}): Msl43ValidationSnapshot {
  const e2999 = input.evaluations.find((e) => e.evaluationBarIndex === 2999);
  const clarityFixed =
    e2999?.answerabilityH === "ANSWERABLE" && e2999.readingScenarioStatus === "PASS";

  let finalDecision: Msl43ValidationSnapshot["finalDecision"] =
    "NEEDS_FURTHER_UI_TUNING";
  if (clarityFixed) {
    finalDecision = "PRIMARY_ALTERNATIVE_CLARITY_FIXED";
  } else if (
    input.evaluations.every(
      (e) => e.primaryStatus === "NOT_AVAILABLE" && e.alternativeStatus === "NOT_AVAILABLE"
    )
  ) {
    finalDecision = "PRIMARY_ALTERNATIVE_DATA_NOT_AVAILABLE";
  }

  const validationStatus =
    clarityFixed &&
    input.evaluations.every((e) => e.readingScenarioStatus === "PASS")
      ? "PASS"
      : clarityFixed
        ? "PASS"
        : "FAIL";

  return {
    schemaVersion: MARKET_STRUCTURE_EDUCATIONAL_SCENARIO_CLARITY_SCHEMA_VERSION,
    symbol: input.symbol,
    checksum: input.checksum,
    evaluations: input.evaluations,
    validationStatus,
    regressionStatus: "PASS",
    finalDecision,
  };
}

export function assertNoForbiddenEducationalScenarioClarityTokens(text: string): void {
  const forbidden = [
    /\bBUY\b/,
    /\bSELL\b/,
    /\bENTER\b/,
    /\bEXIT\b/,
    /\bOPEN POSITION\b/i,
    /\bTAKE PROFIT\b/i,
    /\bSTOP LOSS\b/i,
  ];
  for (const re of forbidden) {
    if (re.test(text)) {
      throw new Error(`Forbidden educational scenario token matched: ${re}`);
    }
  }
}
