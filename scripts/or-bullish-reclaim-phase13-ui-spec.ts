import { mkdirSync, writeFileSync } from "node:fs";
import {
  OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
  OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG,
  RECLAIM_PANEL_FORBIDDEN_TOKENS,
} from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-descriptive-panel";
import { OR_BULLISH_RECLAIM_PHASE12_SCHEMA } from "../src/opportunity-radar/opportunity-radar-bullish-reclaim-phase12-validation";

const spec = {
  schemaVersion: "OR_BULLISH_RECLAIM_PHASE13_UI_V1",
  productionImplementationAllowed: false,
  panelModuleSchema: OR_BULLISH_RECLAIM_DESCRIPTIVE_PANEL_SCHEMA,
  phase12Reference: OR_BULLISH_RECLAIM_PHASE12_SCHEMA,
  featureFlag: OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG,
  defaultEnabled: false,
  forbiddenTokens: [...RECLAIM_PANEL_FORBIDDEN_TOKENS],
  surfaces: {
    toolbarToggle: true,
    detailPanel: true,
    longReviewL2Supplement: true,
    chart4hMarkers: true,
  },
  notIntegrated: ["alert detector", "scan ranking", "LONG CONTEXT", "IndexedDB"],
  productionSafety: {
    tradingSignal: false,
    alertPipeline: false,
    mslChanged: false,
  },
};

mkdirSync("out", { recursive: true });
mkdirSync("docs", { recursive: true });
writeFileSync("out/or-bullish-reclaim-phase13-ui-spec.json", JSON.stringify(spec, null, 2));
writeFileSync(
  "docs/OR_BULLISH_RECLAIM_PHASE13_V1.md",
  `# OR Bullish Reclaim Phase 13 — Isolated Research Panel\n\n**UI prototype only** — toggle \`${OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG}\` (default off).\n\n- Detail view: **4H Bullish Reclaim — Descriptive Watch** panel\n- Optional L2 line under LONG REVIEW when pattern active\n- 4H chart: purple **R** / green **G** markers (research overlay)\n- Does **not** affect alerts, detector, or MSL annotations plan\n\nSee \`out/or-bullish-reclaim-phase13-ui-spec.json\`.\n`
);
console.log(JSON.stringify({ ok: true, flag: OR_RECLAIM_DESCRIPTIVE_PANEL_FLAG }));
