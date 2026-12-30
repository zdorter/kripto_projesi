import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatOpportunityDateLocal,
  formatOpportunityDateTimeLocal,
  formatOpportunityDisplayFromUtcIso,
  formatOpportunityTimeLocal,
} from "../opportunity-radar-display-format";
import {
  buildBullishReclaim4hWatchList,
  formatReclaimBarLocalParts,
} from "../opportunity-radar-bullish-reclaim-watch-list";
import type { Candle } from "../../wave/types";

function localMs(y: number, mo: number, d: number, h: number, mi: number): number {
  return new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
}

describe("opportunity-radar display format", () => {
  it("date DD/MM/YY with leading zeros", () => {
    assert.equal(formatOpportunityDateLocal(localMs(2026, 11, 6, 0, 0)), "06/11/26");
    assert.equal(formatOpportunityDateLocal(localMs(2027, 1, 1, 0, 0)), "01/01/27");
    assert.equal(formatOpportunityDateLocal(localMs(2026, 12, 31, 0, 0)), "31/12/26");
  });

  it("datetime DD/MM/YY HH:mm 24-hour", () => {
    assert.equal(formatOpportunityDateTimeLocal(localMs(2026, 11, 6, 0, 0)), "06/11/26 00:00");
    assert.equal(formatOpportunityDateTimeLocal(localMs(2026, 11, 6, 11, 5)), "06/11/26 11:05");
    assert.equal(formatOpportunityDateTimeLocal(localMs(2026, 11, 6, 23, 59)), "06/11/26 23:59");
    assert.ok(!/AM|PM/i.test(formatOpportunityDateTimeLocal(localMs(2026, 11, 6, 14, 0))));
  });

  it("formats UTC ISO for UI without altering stored value", () => {
    const iso = "2026-11-06T08:00:00.000Z";
    const ms = Date.parse(iso);
    assert.equal(formatOpportunityDisplayFromUtcIso(iso), formatOpportunityDateTimeLocal(ms));
    assert.equal(iso, "2026-11-06T08:00:00.000Z");
  });

  it("reclaim watch list parts use fixed DD/MM/YY and HH:mm", () => {
    const ms = localMs(2026, 11, 7, 7, 0);
    const parts = formatReclaimBarLocalParts(ms);
    assert.equal(parts.reclaimDateLocal, "07/11/26");
    assert.equal(parts.reclaimTimeLocal, formatOpportunityTimeLocal(ms));
    assert.equal(parts.reclaimTimeLocal, "07:00");
  });

  it("watch list sort still uses reclaimTimeMs not formatted strings", () => {
    function c(i: number, open: number, high: number, low: number, close: number): Candle {
      return { time: 1_700_000_000_000 + i * 14_400_000, open, high, low, close, volume: 1 };
    }
    const base = Array.from({ length: 90 }, (_, i) => c(i, 100, 101, 99, 100.5));
    const r = 52;
    const rHigh = base[r]!.high;
    base[r] = c(r, rHigh, rHigh, rHigh - 1, rHigh - 0.5);
    base[r + 1] = c(r + 1, rHigh - 0.2, rHigh + 1, rHigh - 0.5, rHigh + 0.3);
    const later = base.slice();
    const g2 = 60;
    const r2 = g2 - 1;
    const r2High = later[r2]!.high;
    later[r2] = c(r2, r2High, r2High, r2High - 1, r2High - 0.5);
    later[g2] = c(g2, r2High - 0.2, r2High + 1, r2High - 0.5, r2High + 0.3);
    const model = buildBullishReclaim4hWatchList(
      { BTCUSDT: base, ETHUSDT: later },
      true
    );
    assert.ok(model.rows[0]!.reclaimTimeMs >= model.rows[model.rows.length - 1]!.reclaimTimeMs);
  });
});
