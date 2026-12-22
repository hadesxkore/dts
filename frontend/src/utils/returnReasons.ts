/**
 * Common reasons a reviewer returns a request to the end user for revision.
 * The reviewer ticks the ones that apply (and may add details), so the end user
 * knows exactly what to fix.
 *
 * Keep each reason free of ":" — the history display strips text before a colon.
 */
export const RETURN_REASONS = [
  "Missing signature of the requesting office or department head",
  "Incorrect or missing amount",
  "Wrong source of fund or account code",
  "Incomplete item details (specifications, unit or quantity)",
  "Brand name in the item description",
  "Drive link missing or cannot be opened",
  "Missing supporting documents",
  "Wrong or missing date on the PR or OBR",
  "Purpose is unclear",
] as const

/**
 * The remark saved with the "Returned" history entry: the ticked reasons in list
 * order, then the reviewer's own details, separated by "; ".
 */
export function buildReturnRemarks(selected: Iterable<string>, details: string): string {
  const chosen = new Set(selected)
  const parts: string[] = RETURN_REASONS.filter((r) => chosen.has(r))
  const extra = String(details || "").trim()
  if (extra) parts.push(extra)
  return parts.join("; ")
}
