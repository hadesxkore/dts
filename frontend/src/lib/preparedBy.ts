import { toOfficeAcronym } from "../utils/officeAcronym"

// "Prepared by:" on the OBR: first initial, a dot, the last name, then the
// acronym of the preparer's office, e.g. "R. Dela Cruz - PGSO".
//
// Names of end users and procurement users are saved as
// "LASTNAME, Firstname Middlename" (see enduser/procurementuser routes);
// a plain "Firstname Lastname" is handled too.

const ROMAN_OR_SUFFIX = /^(?:i{1,3}|iv|v|vi{0,3}|ix|x|jr\.?|sr\.?)$/i

function titleCaseWord(word: string): string {
  if (ROMAN_OR_SUFFIX.test(word)) {
    return /^(jr|sr)\.?$/i.test(word) ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word.toUpperCase()
  }
  // Keep the case after hyphens/apostrophes: "santos-reyes" -> "Santos-Reyes", "o'neil" -> "O'Neil"
  return word.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase())
}

function titleCase(text: string): string {
  return text.split(/\s+/).filter(Boolean).map(titleCaseWord).join(" ")
}

/** "DELA CRUZ, Raymond A." -> "R. Dela Cruz"; "Raymond Dela Cruz" -> "R. Dela Cruz". */
export function formatPreparedByName(fullName: string): string {
  const name = String(fullName || "").trim().replace(/\s+/g, " ")
  if (!name) return ""

  let first = ""
  let last = ""
  const comma = name.indexOf(",")
  if (comma !== -1) {
    last = name.slice(0, comma).trim()
    first = name.slice(comma + 1).trim().split(" ")[0] || ""
  } else {
    const parts = name.split(" ")
    if (parts.length === 1) return titleCase(name)
    first = parts[0]
    // Drop middle initials such as "A." between first and last name.
    last = parts.slice(1).filter((p, i, arr) => !(i < arr.length - 1 && /^\p{L}\.?$/u.test(p))).join(" ")
  }

  const initial = first ? `${first.charAt(0).toUpperCase()}.` : ""
  return [initial, titleCase(last)].filter(Boolean).join(" ")
}

/** Full "Prepared by" label: "R. Dela Cruz - PGSO" (office part left out if unknown). */
export function formatPreparedByLabel(fullName: string, office?: string): string {
  const raw = String(fullName || "").trim()
  if (!raw || raw === "System Administrator") return raw

  const name = formatPreparedByName(raw)
  const officeText = String(office || "").trim()
  const acronym = officeText && officeText.toUpperCase() !== "N/A" ? toOfficeAcronym(officeText) : ""
  return acronym ? `${name} - ${acronym}` : name
}
