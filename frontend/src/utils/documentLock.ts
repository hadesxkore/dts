type LogLike = { label?: string; createdAt?: string }

/**
 * True when the document's most recent review decision is an approval.
 * Once approved, the end user can no longer update the request. If an office
 * later returns the document, the latest decision becomes "returned" and
 * updating is allowed again so the end user can revise it.
 *
 * Works regardless of log ordering: uses createdAt when available, otherwise
 * assumes the end-user list order (newest log first).
 */
export function isApprovedForEndUser(logs: LogLike[] | null | undefined): boolean {
  const list = Array.isArray(logs) ? logs : []
  let latest: { kind: "approved" | "returned"; time: number; index: number } | null = null

  list.forEach((log, index) => {
    const label = String(log?.label || "").trim().toLowerCase()
    const kind = label.startsWith("approved") || /:\s*approved\b/.test(label)
      ? "approved"
      : label.startsWith("returned") || label.includes("for revision") || label.includes("transferred to end user")
        ? "returned"
        : null
    if (!kind) return

    const t = new Date(String(log?.createdAt || "")).getTime()
    const time = Number.isFinite(t) ? t : Number.NaN

    if (!latest) {
      latest = { kind, time, index }
      return
    }
    const bothTimed = Number.isFinite(time) && Number.isFinite(latest.time)
    const isNewer = bothTimed ? time > latest.time : index < latest.index // newest-first fallback
    if (isNewer) latest = { kind, time, index }
  })

  return (latest as { kind: string } | null)?.kind === "approved"
}

export const APPROVED_LOCK_MESSAGE = "This request has already been approved and can no longer be updated."
