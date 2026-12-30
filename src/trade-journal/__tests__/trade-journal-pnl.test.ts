import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  grossPnlUsdt,
  netPnlUsdt,
  marginEstimateUsdt,
  riskUsdt,
  rMultiple,
  classifyResultFromNetPnl,
} from "../trade-journal-pnl";

describe("trade-journal pnl", () => {
  it("LONG gross pnl uses notional without double leverage", () => {
    const gross = grossPnlUsdt("LONG", 100, 110, 1000);
    assert.equal(gross, 100);
  });

  it("SHORT gross pnl", () => {
    const gross = grossPnlUsdt("SHORT", 100, 90, 1000);
    assert.equal(gross, 100);
  });

  it("net pnl fees and funding sign", () => {
    assert.equal(netPnlUsdt(100, 5, 2), 97);
  });

  it("margin estimate from leverage", () => {
    assert.equal(marginEstimateUsdt(1000, 10), 100);
  });

  it("R multiple", () => {
    const risk = riskUsdt("LONG", 100, 95, 1000);
    assert.equal(rMultiple(50, risk), 1);
  });

  it("classify break even", () => {
    assert.equal(classifyResultFromNetPnl(0.005), "BREAK_EVEN");
  });
});
