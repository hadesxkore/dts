/**
 * The route a request has taken through the offices, built from its history.
 *
 * Requests do not follow one fixed path (GSO → BUDGET → back to the end user →
 * PTO → ...), so the steps are the offices it has actually been with, in order,
 * ending with where it is now and how long it has been there.
 */

export type JourneyLog = { label: string; office?: string; at?: string | number | null }

export type JourneyStop = {
  /** Office name as shown, e.g. "GSO", "BUDGET", or the requesting office. */
  office: string
  /** True when the stop is the requesting (end-user) office. */
  isRequester: boolean
  /** Why it is there, e.g. "Pre-validation", "OBR Signing", "For revision". */
  purpose: string
  /** When it was sent here. */
  arrivedAt: number
  /** When the office logged receiving it; 0 = not received yet. */
  receivedAt: number
  /** When it left; 0 = still here. */
  leftAt: number
}

export type JourneyEnd = { kind: "completed" | "discontinued"; at: number } | null

export type Journey = {
  stops: JourneyStop[]
  end: JourneyEnd
  /** The stop it is at now (last stop), or null when finished. */
  current: JourneyStop | null
}

const toMs = (v: JourneyLog["at"]) => {
  if (v === null || v === undefined || v === "") return 0
  const t = typeof v === "number" ? v : new Date(v).getTime()
  return Number.isFinite(t) ? t : 0
}

/** Strips a short leading office prefix such as "GSO: " before the action word. */
const actionText = (label: string) =>
  label.trim().replace(/^[a-z0-9_ -]{1,15}:\s*(?=(submitted|received|approved|returned|transferred|completed|discontinued|cancel))/i, "")

const isEndUser = (office: string) => /end[\s-]*user/i.test(office)

/** "Transferred to BUDGET (For DV checking)" -> { office: "BUDGET", purpose: "For DV checking" } */
function parseTransfer(label: string): { office: string; purpose: string } | null {
  const m = label.match(/^transferred\s+to\s+([^(:]+?)\s*(?:\(([^)]*)\)|:\s*(.*))?\s*$/i)
  if (!m) return null
  const purpose = String(m[2] ?? m[3] ?? "").trim()
  return { office: m[1].trim(), purpose: /^reprocessed$/i.test(purpose) ? "" : purpose }
}

const sameOffice = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function buildJourney(input: {
  logs: JourneyLog[]
  /** Oldest first. Pass logs in the order they happened. */
  status: string
  requestingOffice: string
  createdAt?: string | number | null
}): Journey {
  const requester = String(input.requestingOffice || "").trim() || "Requesting office"
  const status = String(input.status || "").trim().toLowerCase()
  const logs = (Array.isArray(input.logs) ? input.logs : [])
    .map((l) => ({ label: String(l?.label || "").trim(), office: String(l?.office || "").trim(), at: toMs(l?.at) }))
    .filter((l) => l.label)

  const stops: JourneyStop[] = []
  let end: JourneyEnd = null

  const startAt = toMs(input.createdAt ?? null) || logs[0]?.at || 0
  // Every request starts with GSO pre-validation.
  stops.push({ office: "GSO", isRequester: false, purpose: "Pre-validation", arrivedAt: startAt, receivedAt: startAt, leftAt: 0 })

  const current = () => stops[stops.length - 1]
  const moveTo = (office: string, purpose: string, at: number, received: boolean) => {
    const cur = current()
    if (cur && !cur.leftAt) cur.leftAt = at
    const requesterStop = isEndUser(office) || sameOffice(office, requester)
    stops.push({
      office: requesterStop ? requester : office.toUpperCase(),
      isRequester: requesterStop,
      purpose,
      arrivedAt: at,
      receivedAt: received ? at : 0,
      leftAt: 0,
    })
  }

  for (const log of logs) {
    const text = actionText(log.label)
    const lower = text.toLowerCase()

    if (lower.startsWith("transferred to")) {
      const t = parseTransfer(text)
      if (t) moveTo(t.office, t.purpose, log.at, false)
      continue
    }

    if (lower.startsWith("received")) {
      const cur = current()
      const byEndUser = /received\s+by\s+end[\s-]*user/i.test(text)
      // Offices are named inconsistently in the history ("GSO", the full office
      // name, "SYSTEM ADMINISTRATOR" when an admin acts for them), so a receipt is credited to the
      // office the request was last sent to. Only the end user receiving it moves it.
      if (byEndUser && !cur.isRequester) {
        moveTo(requester, "", log.at, true)
        continue
      }
      if (!cur.receivedAt) cur.receivedAt = log.at
      const task = text.match(/received\s+for\s+(.+)$/i)?.[1]?.trim()
      if (task && !cur.purpose) cur.purpose = task
      continue
    }

    if (lower.startsWith("returned to pre-validation")) {
      moveTo("GSO", "Pre-validation", log.at, true)
      continue
    }

    if (lower.startsWith("returned to end user")) {
      const remark = text.split(":").slice(1).join(":").trim()
      moveTo(requester, remark || "Returned", log.at, false)
      continue
    }

    if (lower.startsWith("completed")) {
      const cur = current()
      if (!cur.leftAt) cur.leftAt = log.at
      end = { kind: "completed", at: log.at }
      continue
    }

    if (lower.startsWith("discontinued") || lower.startsWith("cancel")) {
      const cur = current()
      if (!cur.leftAt) cur.leftAt = log.at
      end = { kind: "discontinued", at: log.at }
      continue
    }
  }

  // The status is the final word on finished requests and on a request sent back
  // for revision (which stays in pre-validation in the history).
  if (!end && (status === "completed" || status === "approved")) {
    const at = logs[logs.length - 1]?.at || 0
    const cur = current()
    if (!cur.leftAt) cur.leftAt = at
    end = { kind: "completed", at }
  }
  if (!end && (status === "discontinued" || status === "cancelled" || status === "canceled")) {
    const at = logs[logs.length - 1]?.at || 0
    const cur = current()
    if (!cur.leftAt) cur.leftAt = at
    end = { kind: "discontinued", at }
  }
  if (!end && status === "for-revision" && !current().isRequester) {
    const returned = [...logs].reverse().find((l) => actionText(l.label).toLowerCase().startsWith("returned"))
    moveTo(requester, "For revision", returned?.at || Date.now(), true)
  }

  return { stops, end, current: end ? null : current() }
}

/** "2d 3h", "4h 15m", "12m", "just now" */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 60000) return "just now"
  const mins = Math.floor(ms / 60000)
  const days = Math.floor(mins / 1440)
  const hours = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  if (days > 0) return hours ? `${days}d ${hours}h` : `${days}d`
  if (hours > 0) return m ? `${hours}h ${m}m` : `${hours}h`
  return `${m}m`
}
