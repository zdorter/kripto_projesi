import type {
  EducationalStructuralChartAnnotationItem,
  MarketStructureEducationalStructuralChartAnnotation,
} from "../wave/market-structure/market-structure-educational-structural-chart-annotation-types";
import type { UiEducationalAnnotationVisibility } from "./market-structure-ui-educational-structural-chart-annotation-types";
export function readEducationalAnnotationVisibilityFromDom(): UiEducationalAnnotationVisibility {
  const chk = (id: string, fallback: boolean) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    return el ? el.checked : fallback;
  };
  const enabled = chk("msl-edu-annotations", true);
  return {
    enabled,
    structure: chk("msl-edu-ann-structure", true),
    scenarios: chk("msl-edu-ann-scenarios", true),
    watch: chk("msl-edu-ann-watch", true),
    htfLtf: chk("msl-edu-ann-htf-ltf", true),
    location: chk("msl-edu-ann-location", true),
    review: chk("msl-edu-ann-review", true),
    timeline: chk("msl-edu-ann-timeline", true),
  };
}

const CATEGORY_MAP: Record<
  EducationalStructuralChartAnnotationItem["category"],
  keyof Omit<UiEducationalAnnotationVisibility, "enabled">
> = {
  STRUCTURE: "structure",
  SCENARIOS: "scenarios",
  WATCH: "watch",
  HTF_LTF: "htfLtf",
  LOCATION: "location",
  REVIEW: "review",
  TIMELINE: "timeline",
  META: "structure",
};

export function filterEducationalAnnotations(
  annotation: MarketStructureEducationalStructuralChartAnnotation,
  visibility: UiEducationalAnnotationVisibility
): EducationalStructuralChartAnnotationItem[] {
  if (!visibility.enabled) {
    return [];
  }
  return annotation.educationalAnnotations.filter((a) => {
    if (!a.visible) {
      return false;
    }
    const key = CATEGORY_MAP[a.category];
    return visibility[key];
  });
}

export function semanticColorToCss(color: EducationalStructuralChartAnnotationItem["semanticColor"]): string {
  switch (color) {
    case "BULLISH_CONTEXT":
      return "#26a69a";
    case "BEARISH_CONTEXT":
      return "#ef5350";
    case "WATCH":
      return "#e8b84a";
    case "STRUCTURAL_REFERENCE":
      return "#5b9cf5";
    case "EDUCATIONAL_META":
      return "#9b87f5";
    default:
      return "#8b98a8";
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderEducationalStructuralChartAnnotationPanelHtml(
  annotation: MarketStructureEducationalStructuralChartAnnotation,
  visibility: UiEducationalAnnotationVisibility
): string {
  const filtered = filterEducationalAnnotations(annotation, visibility);
  const lines = annotation.scenarioSummaryLines
    .map((l) => `<div>${escapeHtml(l)}</div>`)
    .join("");
  const whatIf = annotation.whatIfNotesTr
    .map((l, i) => `<li>${i + 1}. ${escapeHtml(l)}</li>`)
    .join("");
  const annList = filtered
    .filter((a) => a.type !== "EDUCATIONAL_NOTE")
    .slice(0, 20)
    .map(
      (a) =>
        `<div class="edu-ann-line" style="border-left:3px solid ${semanticColorToCss(a.semanticColor)}"><strong>${escapeHtml(a.title)}</strong>${a.barIndex != null ? ` · E=${a.barIndex}` : ""}<br/>${escapeHtml(a.text || a.shortText)}</div>`
    )
    .join("");
  return `
<div class="edu-struct-panel">
  <div class="edu-struct-title">CURRENT STRUCTURE</div>
  <div class="edu-struct-body">${lines || "—"}</div>
  <div class="edu-struct-title">HANGİ DURUMDA NE OLUR?</div>
  <ol class="edu-what-if">${whatIf}</ol>
  <div class="edu-struct-title">ANNOTATIONS</div>
  <div class="edu-ann-list">${annList || "—"}</div>
  <p class="muted edu-disclaimer">Eğitim amaçlı · RESEARCH ONLY · NO TRADING SIGNAL</p>
</div>`;
}

export function chartAnnotationsForPriceLines(
  annotation: MarketStructureEducationalStructuralChartAnnotation,
  visibility: UiEducationalAnnotationVisibility
): { price: number; title: string; color: string }[] {
  return filterEducationalAnnotations(annotation, visibility)
    .filter((a) => a.price != null && a.side === "CHART")
    .slice(0, 8)
    .map((a) => ({
      price: a.price!,
      title: a.shortText,
      color: semanticColorToCss(a.semanticColor),
    }));
}
