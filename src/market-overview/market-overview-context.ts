import {
  directionFromPercentChange,
  altcoinBreadthFromDirections,
  marketSizeLabelFromChange,
} from "./market-overview-direction";
import type {
  MarketContextSummary,
  MarketMetricSnapshot,
  MarketOverviewBundle,
} from "./market-overview-types";

function metricById(
  metrics: readonly MarketMetricSnapshot[],
  id: MarketMetricSnapshot["id"]
): MarketMetricSnapshot | undefined {
  return metrics.find((m) => m.id === id);
}

export function buildMarketContextSummary(
  bundle: MarketOverviewBundle
): MarketContextSummary {
  const total = metricById(bundle.metrics, "total");
  const btcD = metricById(bundle.metrics, "btc_d");
  const usdtD = metricById(bundle.metrics, "usdt_d");
  const total2 = metricById(bundle.metrics, "total2");
  const total3 = metricById(bundle.metrics, "total3");
  const othersD = metricById(bundle.metrics, "others_d");
  const stables = bundle.stablecoinSupply;

  const marketSize = marketSizeLabelFromChange(total?.change24hPct ?? null);
  const btcArrow = directionFromPercentChange(btcD?.change24hPct ?? null);
  const stableSize = marketSizeLabelFromChange(stables.change24hPct ?? null);

  const usdtArrow = directionFromPercentChange(usdtD?.change24hPct ?? null);
  let riskPreferenceNote = "Stablecoin share context unavailable.";
  if (usdtArrow === "UP") {
    riskPreferenceNote =
      "USDT.D rising — higher stablecoin share; potentially more defensive positioning (observational, not confirmed outflows).";
  } else if (usdtArrow === "DOWN") {
    riskPreferenceNote =
      "USDT.D falling — lower stablecoin share; risk-appetite context may be improving (observational).";
  } else if (usdtArrow === "FLAT") {
    riskPreferenceNote = "USDT.D stable — mixed risk-preference context.";
  }

  const altcoinBreadth = altcoinBreadthFromDirections(
    directionFromPercentChange(total2?.change24hPct ?? null),
    directionFromPercentChange(total3?.change24hPct ?? null),
    directionFromPercentChange(othersD?.change24hPct ?? null)
  );

  const stale =
    bundle.metrics.some((m) => m.stale) || stables.stale || bundle.partialFailure;

  return {
    marketSize,
    marketSizeNote:
      marketSize === "EXPANDING"
        ? "Total market cap expanding vs prior observation."
        : marketSize === "CONTRACTING"
          ? "Total market cap contracting vs prior observation."
          : marketSize === "FLAT"
            ? "Total market cap roughly unchanged (within neutral band)."
            : "Total market cap direction unavailable.",
    riskPreferenceNote,
    btcDominanceArrow: btcArrow,
    btcDominanceNote:
      "BTC.D is a relative share of market cap — not direct proof of flows into or out of Bitcoin.",
    stablecoinSupply: stableSize,
    stablecoinSupplyNote:
      stableSize === "EXPANDING"
        ? "Stablecoin circulating supply is expanding."
        : stableSize === "CONTRACTING"
          ? "Stablecoin circulating supply is contracting."
          : stableSize === "FLAT"
            ? "Stablecoin supply roughly unchanged."
            : "Stablecoin supply trend unavailable.",
    altcoinBreadth,
    altcoinBreadthNote:
      altcoinBreadth === "EXPANDING"
        ? "Broader altcoin cap metrics mostly rising (approximate universe)."
        : altcoinBreadth === "CONTRACTING"
          ? "Broader altcoin cap metrics mostly falling (approximate universe)."
          : altcoinBreadth === "MIXED"
            ? "Altcoin metrics mixed — participation not uniform."
            : "Altcoin breadth unavailable.",
    asOfUtc: total?.asOfUtc ?? stables.asOfUtc,
    stale,
  };
}
