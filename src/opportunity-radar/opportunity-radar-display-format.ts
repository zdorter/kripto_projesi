/**
 * Opportunity Radar user-visible date/time (display only).
 * Fixed: DD/MM/YY and DD/MM/YY HH:mm (24-hour), local timezone via `Date` fields.
 */

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatOpportunityDateLocal(timeMs: number): string {
  const d = new Date(timeMs);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${pad2(d.getFullYear() % 100)}`;
}

export function formatOpportunityTimeLocal(timeMs: number): string {
  const d = new Date(timeMs);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatOpportunityDateTimeLocal(timeMs: number): string {
  return `${formatOpportunityDateLocal(timeMs)} ${formatOpportunityTimeLocal(timeMs)}`;
}

export function formatOpportunityDisplayFromUtcIso(
  isoUtc: string | null | undefined,
  withTime = true
): string {
  if (!isoUtc?.trim()) {
    return "—";
  }
  const ms = Date.parse(isoUtc);
  if (!Number.isFinite(ms)) {
    return isoUtc;
  }
  return withTime ? formatOpportunityDateTimeLocal(ms) : formatOpportunityDateLocal(ms);
}
