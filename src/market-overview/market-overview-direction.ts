import {
  MARKET_DIRECTION_FLAT_EPSILON_PCT,
  type AltcoinBreadthLabel,
  type MarketSizeLabel,
  type MetricDirectionArrow,
} from "./market-overview-types";

export function directionFromPercentChange(
  changePct: number | null | undefined,
  epsilon = MARKET_DIRECTION_FLAT_EPSILON_PCT
): MetricDirectionArrow {
  if (changePct === null || changePct === undefined || Number.isNaN(changePct)) {
    return "UNKNOWN";
  }
  if (changePct > epsilon) {
    return "UP";
  }
  if (changePct < -epsilon) {
    return "DOWN";
  }
  return "FLAT";
}

export function marketSizeLabelFromChange(changePct: number | null): MarketSizeLabel {
  const dir = directionFromPercentChange(changePct);
  if (dir === "UP") {
    return "EXPANDING";
  }
  if (dir === "DOWN") {
    return "CONTRACTING";
  }
  if (dir === "FLAT") {
    return "FLAT";
  }
  return "UNKNOWN";
}

export function altcoinBreadthFromDirections(
  total2Dir: MetricDirectionArrow,
  total3Dir: MetricDirectionArrow,
  othersDir: MetricDirectionArrow
): AltcoinBreadthLabel {
  const dirs = [total2Dir, total3Dir, othersDir].filter((d) => d !== "UNKNOWN");
  if (dirs.length === 0) {
    return "UNKNOWN";
  }
  const up = dirs.filter((d) => d === "UP").length;
  const down = dirs.filter((d) => d === "DOWN").length;
  if (up > 0 && down > 0) {
    return "MIXED";
  }
  if (up >= 2 || (up === 1 && dirs.length === 1)) {
    return "EXPANDING";
  }
  if (down >= 2 || (down === 1 && dirs.length === 1)) {
    return "CONTRACTING";
  }
  if (dirs.every((d) => d === "FLAT")) {
    return "MIXED";
  }
  return "MIXED";
}

export function formatDirectionArrow(arrow: MetricDirectionArrow): string {
  switch (arrow) {
    case "UP":
      return "↑";
    case "DOWN":
      return "↓";
    case "FLAT":
      return "→";
    default:
      return "—";
  }
}

export function directionCssClass(arrow: MetricDirectionArrow): string {
  switch (arrow) {
    case "UP":
      return "or-mkt-dir-up";
    case "DOWN":
      return "or-mkt-dir-down";
    case "FLAT":
      return "or-mkt-dir-flat";
    default:
      return "or-mkt-dir-unknown";
  }
}
