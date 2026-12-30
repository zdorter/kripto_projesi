export type EducationalReadingStepStatus = "COMPLETE" | "CURRENT" | "PENDING";

export interface EducationalReadingWorkflowStep {
  stepNumber: number;
  stepId: string;
  title: string;
  status: EducationalReadingStepStatus;
  prompt: string;
  lines: readonly string[];
}

export interface EducationalReadingChecklistItem {
  id: string;
  label: string;
  understood: boolean;
}

export interface EducationalReadingWorkflowModel {
  schemaVersion: "1.0";
  title: string;
  disclaimer: string;
  currentStepNumber: number;
  nextStepNumber: number | null;
  steps: readonly EducationalReadingWorkflowStep[];
  checklist: readonly EducationalReadingChecklistItem[];
  whatWouldChangeLines: readonly string[];
}
