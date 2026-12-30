import type { OpportunityRadarSymbol } from "../opportunity-radar/opportunity-radar-types";

/** Shared overview + reclaim watch list row attribute. */
export const OR_SYMBOL_ROW_DATA_ATTR = "data-or-symbol";

export function readOpportunityRadarSymbolFromRow(
  row: HTMLElement
): OpportunityRadarSymbol | null {
  const sym = row.dataset.orSymbol;
  return sym ? (sym as OpportunityRadarSymbol) : null;
}

/**
 * Binds click + Enter/Space on rows marked with data-or-symbol (overview MTF table, reclaim watch list).
 */
export function bindOpportunityRadarSymbolRows(
  root: ParentNode,
  onSelect: (symbol: OpportunityRadarSymbol) => void
): void {
  for (const tr of root.querySelectorAll<HTMLTableRowElement>("[data-or-symbol]")) {
    const activate = (): void => {
      const sym = readOpportunityRadarSymbolFromRow(tr);
      if (sym) {
        onSelect(sym);
      }
    };
    tr.addEventListener("click", activate);
    tr.addEventListener("keydown", (ev: KeyboardEvent) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        activate();
      }
    });
  }
}
