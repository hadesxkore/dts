/**
 * Shortens an office/department name to its acronym for compact display.
 *
 * Examples:
 * - "OFFICE OF THE PROVINCIAL GENERAL SERVICES"  -> "PGSO"
 * - "Office of the Provincial Governor"          -> "PGO"
 * - "Provincial Budget Office"                   -> "PBO"
 * - "Provincial Treasurer's Office"              -> "PTO"
 * - "Bids and Awards Committee"                  -> "BAC"
 * - "Provincial General Services Office (PGSO)"  -> "PGSO"
 * - "GSO" / "BAC"                                -> unchanged
 */

const STOP_WORDS = new Set(["of", "the", "and", "for", "&", "in", "on", "at", "to", "a", "an"])

/** Names whose conventional acronym doesn't follow the first-letter rule. */
const KNOWN_ACRONYMS: Record<string, string> = {
  "bids and awards committee": "BAC",
}

export function toOfficeAcronym(name: string | null | undefined): string {
  const raw = String(name || "").trim()
  if (!raw) return ""

  // Explicit acronym in parentheses, e.g. "Provincial Budget Office (PBO)".
  const paren = raw.match(/\(([A-Za-z0-9&-]{2,10})\)\s*$/)
  if (paren) return paren[1].toUpperCase()

  // Already short (single token such as "GSO", "PGO", "BAC").
  if (!/\s/.test(raw)) return raw.toUpperCase()

  const key = raw.toLowerCase().replace(/\s+/g, " ")
  if (KNOWN_ACRONYMS[key]) return KNOWN_ACRONYMS[key]

  // "Office of the X Y" -> "X Y Office" (Philippine government convention, e.g. PGSO, PGO).
  let normalized = raw.replace(/^office\s+of\s+(?:the\s+)?(.+)$/i, "$1 Office")

  // Drop possessives: "Governor's" -> "Governor".
  normalized = normalized.replace(/['’]s\b/gi, "")

  const letters = normalized
    .split(/[\s/,-]+/)
    .map((w) => w.trim())
    .filter((w) => w && !STOP_WORDS.has(w.toLowerCase()))
    .map((w) => w[0])
    .join("")
    .toUpperCase()

  return letters || raw
}
