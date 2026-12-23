/**
 * Decides whether two office names mean the same office, e.g. the "BUDGET" in
 * "Transferred to BUDGET (...)" and an account's "OFFICE OF THE PROVINCIAL BUDGET".
 *
 * Known offices are recognised by full name or acronym; every other office must
 * have the same name. A "contains" match is not safe here: it made "OPG" and
 * "OPGS", or the Governor and the Vice Governor, count as one office, and the
 * receiving office then could not receive the document.
 */
const KNOWN_OFFICES: Array<[key: string, pattern: RegExp]> = [
  ["gso", /general services|\b(gso|pgso|opgs|opgso)\b/],
  ["bac", /\bbids\b|\bawards\b|\bbac\b/],
  ["budget", /budget|\b(pbo|opb|opbo)\b/],
  ["pto", /treasurer|treasury|\b(pto|opt)\b/],
  // Whole-name matches: these words also appear in the names of other offices.
  ["pgo", /^(((office of )?(the )?(provincial )?governor('?s)?( office)?)|pgo|opg)$/],
  ["accounting", /^(((office of )?(the )?(provincial )?(accountant|accounting)('?s)?( office)?)|opacc)$/],
  // The Admin Office, never the System Administrator account.
  ["admin", /^(((office of )?(the )?(provincial )?admin(istrator)?('?s)?( office)?)|opa|opao)$/],
  ["end user", /end users?\b/],
]

export function normalizeOfficeKey(officeRaw: string): string {
  const s = String(officeRaw || "")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    // Transfer entries keep only the text before "(" or ":", so compare that part.
    .replace(/[(:].*$/, "")
    .replace(/\s+/g, " ")
    .trim()
  if (!s) return ""
  return KNOWN_OFFICES.find(([, pattern]) => pattern.test(s))?.[0] ?? s
}

export function officeMatches(aRaw: string, bRaw: string): boolean {
  const a = normalizeOfficeKey(aRaw)
  return Boolean(a) && a === normalizeOfficeKey(bRaw)
}
