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

  // Sub-units: "Office of the Provincial Governor - Bids and Awards" -> "PGO-BA",
  // "Office of the Provincial Governor-ABE Division" -> "PGO-AD".
  const sub = raw.match(/^(office\s+of\s+.+?)\s*-\s*(.+)$/i)
  if (sub) {
    const head = toOfficeAcronym(sub[1])
    const tail = initials(sub[2])
    if (head && tail) return `${head}-${tail}`
  }

  // "Office of the X Y" -> "X Y Office" (Philippine government convention, e.g. PGSO, PGO).
  // Skip the extra "Office" when the name already ends with it ("Office of the ... Services Office").
  let normalized = raw.replace(/^office\s+of\s+(?:the\s+)?(.+?)(?:\s+office)?$/i, "$1 Office")

  // Drop possessives: "Governor's" -> "Governor".
  normalized = normalized.replace(/['’]s\b/gi, "")

  return initials(normalized) || raw
}

/**
 * Maps office/department name -> its acronym, taken from the record's description
 * (where admins keep the acronym, e.g. "PG-ENRO"). Long descriptions are ignored.
 */
export function acronymsFrom(records: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!Array.isArray(records)) return out
  for (const r of records as Array<{ name?: unknown; description?: unknown }>) {
    const name = String(r?.name ?? "").trim()
    const desc = String(r?.description ?? "").trim()
    if (name && desc && desc.length <= 30) out[name] = desc
  }
  return out
}

function initials(text: string): string {
  return text
    .split(/[\s/,-]+/)
    .map((w) => w.trim())
    .filter((w) => w && !STOP_WORDS.has(w.toLowerCase()))
    .map((w) => w[0])
    .join("")
    .toUpperCase()
}
