import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  validateSymbol,
  validateTpSlOrder,
  parseDatetimeLocal,
} from "../trade-journal-validation";

describe("trade-journal validation", () => {
  it("validates LONG TP/SL order", () => {
    assert.doesNotThrow(() =>
      validateTpSlOrder("LONG", 100, 110, 95, false)
    );
  });

  it("rejects invalid LONG order", () => {
    assert.throws(() => validateTpSlOrder("LONG", 100, 90, 95, false));
  });

  it("validates SHORT TP/SL order", () => {
    assert.doesNotThrow(() =>
      validateTpSlOrder("SHORT", 100, 90, 110, false)
    );
  });

  it("allows draft without TP/SL", () => {
    assert.doesNotThrow(() =>
      validateTpSlOrder("LONG", 100, null, null, true)
    );
  });

  it("normalizes symbol", () => {
    assert.equal(validateSymbol(" btc/usdt "), "BTCUSDT");
  });

  it("parses local datetime to ISO", () => {
    const iso = parseDatetimeLocal("2024-06-01", "14:30");
    assert.ok(iso.includes("T"));
  });
});
