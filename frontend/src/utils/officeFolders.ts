const officeKey = (name: string | null | undefined) => String(name || "").trim().replace(/\s+/g, " ").toLowerCase()

/** True when two office names refer to the same office (letter case and spacing ignored). */
export function sameOffice(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = officeKey(a)
  return ka !== "" && ka === officeKey(b)
}

/**
 * Folder list and per-folder counts from the known offices and the office name
 * stored on each user. Users whose office matches no known office (for example
 * after a rename) get a folder of their own, so they never silently disappear.
 */
export function officeFolders(
  known: string[],
  userOffices: Array<string | null | undefined>,
): { folders: string[]; counts: Record<string, number> } {
  const canonical = new Map(known.map((o) => [officeKey(o), o]))
  const counts: Record<string, number> = {}
  const extra = new Set<string>()
  for (const raw of userOffices) {
    const key = officeKey(raw)
    if (!key) continue
    let name = canonical.get(key)
    if (!name) {
      name = String(raw).trim()
      canonical.set(key, name)
      extra.add(name)
    }
    counts[name] = (counts[name] ?? 0) + 1
  }
  return { folders: [...known, ...[...extra].sort((a, b) => a.localeCompare(b))], counts }
}
