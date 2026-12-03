// OBR No. format: <fund code>-<2-digit year>-<number>, e.g. "100-26-0123".
//   fund code: 200 for the Special Education Fund (SEF), 100 for every other
//              fund (General Fund, etc.)
//   year:      last two digits of the document's year (2026 -> 26)
//
// Fund names come from Source of Funds, so SEF may be stored as "SEF",
// "Special Education Fund", "SEF - Special Education Fund", etc.; match all of
// them, ignoring case and spacing.

export function isSefFund(fund: unknown): boolean {
  const name = String(fund ?? "").trim()
  if (!name) return false
  return /\bSEF\b/i.test(name) || /special\s+education/i.test(name)
}

export function obrFundCode(fund: unknown): "100" | "200" {
  return isSefFund(fund) ? "200" : "100"
}

/** Two-digit year ("26") of a date, or of today if it is missing or invalid. */
export function obrYear(when?: unknown): string {
  let year = new Date().getFullYear()
  if (when !== undefined && when !== null && when !== "") {
    const d = when instanceof Date ? when : new Date(when as string | number)
    if (!Number.isNaN(d.getTime())) year = d.getFullYear()
  }
  return String(year % 100).padStart(2, "0")
}

/** "100-26-" / "200-26-" for a fund, in the year of `when` (default: today). */
export function obrNoPrefix(fund: unknown, when?: unknown): string {
  return `${obrFundCode(fund)}-${obrYear(when)}-`
}

/**
 * Splits a saved OBR No. into the prefix to show and the number after it.
 * The fund code always follows the fund; a year already saved in the number is
 * kept, otherwise the year of `when` is used.
 */
export function splitObrNo(obrNo: unknown, fund: unknown, when?: unknown): { prefix: string; suffix: string } {
  const raw = String(obrNo ?? "").trim().replace(/^No\.?\s*/i, "")
  const m = raw.match(/^\d{3}-(\d{2})-\s*(.*)$/s)
  if (m) return { prefix: `${obrFundCode(fund)}-${m[1]}-`, suffix: m[2].trim() }
  return { prefix: obrNoPrefix(fund, when), suffix: raw }
}
