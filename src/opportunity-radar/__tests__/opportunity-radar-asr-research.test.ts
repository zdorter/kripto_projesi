import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ASR_PROXY_CANDIDATE_FAMILIES,
  asrConceptRelationMatrix,
  asrResearchStatus,
  isValidAsrRange,
  type ActiveStructuralRange,
} from "../opportunity-radar-asr-research";

describe("opportunity-radar ASR research (read-only)", () => {
  it("concept matrix covers MSL spine, protected, BOS, and dealing range gap", () => {
    const ids = asrConceptRelationMatrix().map((r) => r.concept);
    assert.ok(ids.includes("MSL_SPINE_SH_SL"));
    assert.ok(ids.includes("PROTECTED_HIGH_LOW"));
    assert.ok(ids.includes("BOS"));
    assert.ok(ids.includes("DEALING_RANGE"));
    const dealing = asrConceptRelationMatrix().find((r) => r.concept === "DEALING_RANGE");
    assert.equal(dealing?.relation, "NOT_IN_REPO");
  });

  it("research status stays non-production with proxy blockers", () => {
    const s = asrResearchStatus();
    assert.equal(s.inProduction, false);
    assert.notEqual(s.algorithmization, "READY_FOR_LABELED_REPLAY");
    assert.ok(s.blockers.length >= 2);
  });

  it("validates USB above LSB on same timeframe", () => {
    const range: ActiveStructuralRange = {
      timeframeId: "1H",
      usb: { kind: "USB", price: 8.63, source: "MANUAL_DISCRETIONARY", timeframeId: "1H" },
      lsb: { kind: "LSB", price: 8.26, source: "MANUAL_DISCRETIONARY", timeframeId: "1H" },
    };
    assert.equal(isValidAsrRange(range), true);
    assert.ok(ASR_PROXY_CANDIDATE_FAMILIES.includes("SPINE_SH_SL"));
  });
});
