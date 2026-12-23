import { useEnabledTemplates } from "@/lib/templateSettings"
import { Fragment } from "react"
import { exceedsWorkingLimit } from "@/lib/workingTime"
import HistoryButton from "../../../components/HistoryButton"
import { FileText, ChevronDown, ChevronRight, Printer, RotateCcw, Lock } from "lucide-react"
import { APPROVED_LOCK_MESSAGE } from "../../../utils/documentLock"
import { type DocumentRow, getSubDocAmount, getMainDocSupplierInfo } from "../../types/documentTypes"

/**
 * Returns true when a sub-document should be visible to the end user.
 *
 * Two cases:
 * A) Sub-doc was individually returned via "Transferred to END USER" log
 *    → show once parent has "Received by End User" log
 * B) Parent doc was returned wholesale (status: "returned") and end user
 *    received it — sub-docs have no individual transfer log in this case
 *    → show if parent has "Received by End User" log OR parent status is "returned"
 */
function isSubDocReceivedByEndUser(
  subLogs: Array<{ label?: string; byOffice?: string; createdAt?: string }> | undefined,
  parentLogs: Array<{ label?: string; byOffice?: string; createdAt?: string }> | undefined,
  parentStatus?: string
): boolean {
  const sLogs = Array.isArray(subLogs) ? subLogs : []
  const pLogs = Array.isArray(parentLogs) ? parentLogs : []
  const _pStatus = String(parentStatus || "").trim().toLowerCase()
  void _pStatus

  const isReceivedByEndUserLog = (l: any) => {
    const label = String(l?.label || "").trim().toLowerCase()
    if (!label) return false
    // Prefer explicit end-user receipt
    if (label.startsWith("received by end user")) return true
    // Accept other common variants
    if (label === "received" && String(l?.byOffice || "").trim().toLowerCase().includes("end user")) return true
    if (label.startsWith("received") && label.includes("end user")) return true
    return false
  }

  // Parent-level receipt: only show sub-docs once the END USER actually received it.
  const parentHasReceivedByEndUser = pLogs.some(isReceivedByEndUserLog)
  if (parentHasReceivedByEndUser) return true

  // Individual sub-doc return: sub-doc has its own "Transferred to END USER" log
  const wasTransferredToEndUser = sLogs.some((l) =>
    String(l?.label || "").trim().toLowerCase().startsWith("transferred to end user")
  )
  if (!wasTransferredToEndUser) return false

  // Sub-doc's own received-by-end-user log (fallback)
  return sLogs.some(isReceivedByEndUserLog)
}

type TransferTask = { taskId?: number; task?: string; duration?: string; status?: string }

/**
 * Resolves a raw office name (e.g. from a log's byOffice field) to the
 * matching key in transferTasksByOffice. The map is usually keyed by
 * a short name (e.g. "GSO", "BUDGET") while byOffice may contain the
 * full formal name. Falls back to substring matching.
 */
function resolveOfficeKey(
  rawOffice: string,
  taskMap: Record<string, TransferTask[]>
): string {
  const upper = rawOffice.trim().toUpperCase()
  if (!upper) return upper
  // Exact match first
  if (taskMap[upper] !== undefined) return upper
  // Try substring: key contains rawOffice or rawOffice contains key
  const keys = Object.keys(taskMap)
  const found = keys.find((k) => {
    const ku = k.trim().toUpperCase()
    return ku && (upper.includes(ku) || ku.includes(upper))
  })
  return found || upper
}

type Props = {
  docs: DocumentRow[]
  expandedRows: Set<string>
  actionBusyId: string | null
  transferTasksByOffice: Record<string, TransferTask[]>
  onToggleRow: (id: string) => void
  onPreviewPR: (doc: DocumentRow) => void
  onPreviewOBR: (doc: DocumentRow) => void
  onPreviewDV?: (doc: DocumentRow) => void
  onPreviewPO?: (doc: DocumentRow) => void
  onRoutingSlip?: (doc: DocumentRow) => void
  onHistoryModal: (doc: DocumentRow) => void
  onEditDoc: (doc: DocumentRow) => void
  isUpdateLocked?: (doc: DocumentRow) => boolean
  onEditMainSupplier: (doc: DocumentRow) => void
  onEditSubDoc: (parentDoc: DocumentRow, index: number, sub: NonNullable<DocumentRow["subDocuments"]>[number]) => void
  onCancelDoc: (doc: DocumentRow) => void
  onReprocessDoc: (doc: DocumentRow) => void
  onReprocessSubDoc: (parentDoc: DocumentRow, index: number, sub: any) => void
  onRequestReturnToApprovals?: (doc: DocumentRow) => void
  formatPeso: (raw: string) => string
  parseDurationToMs: (s: string) => number
  formatElapsedShort: (ms: number) => string
}

export default function OngoingTab({
  docs,
  expandedRows,
  actionBusyId,
  transferTasksByOffice,
  onToggleRow,
  onPreviewPR,
  onPreviewOBR,
  onPreviewDV,
  onPreviewPO,
  onRoutingSlip,
  onHistoryModal,
  onEditDoc,
  isUpdateLocked,
  onEditMainSupplier,
  onEditSubDoc,
  onCancelDoc,
  onReprocessDoc,
  onReprocessSubDoc,
  onRequestReturnToApprovals,
  formatPeso,
  parseDurationToMs,
  formatElapsedShort,
}: Props) {
  // Settings → Templates: a template switched off has its button hidden here.
  const templatesOn = useEnabledTemplates()
  const inferOfficeFromStatus = (statusRaw: string) => {
    const s = String(statusRaw || '').trim().toLowerCase()
    if (!s) return ''
    if (s === 'in-budget' || s.includes('budget')) return 'BUDGET'
    if (s === 'in-pto' || s.includes('pto') || s.includes('treasurer')) return 'PTO'
    if (s === 'pending-gso' || s.includes('gso')) return 'GSO'
    if (s === 'pending-bac' || s.includes('bac')) return 'BAC'
    if (s === 'returned') return 'END USER'
    return ''
  }

  const getLatestMovementFromLogs = (logs: any[] | undefined) => {
    const list = Array.isArray(logs) ? logs : []
    if (list.length === 0) return { kind: '', office: '' }

    const normalized = list
      .map((l, idx) => {
        const createdAtRaw = l?.createdAt
        const ts = createdAtRaw ? new Date(String(createdAtRaw)).getTime() : NaN
        return {
          label: String(l?.label || '').trim(),
          byOffice: String(l?.byOffice || '').trim(),
          ts: Number.isFinite(ts) ? ts : null,
          idx,
        }
      })
      .filter((x) => Boolean(x.label))

    if (normalized.length === 0) return { kind: '', office: '' }

    normalized.sort((a, b) => {
      const ta = a.ts
      const tb = b.ts
      if (ta != null && tb != null && ta !== tb) return tb - ta
      if (ta != null && tb == null) return -1
      if (ta == null && tb != null) return 1
      // fallback to original order: later items are newer
      return b.idx - a.idx
    })

    // Find the most recent *movement* log.
    // Some logs are informational (e.g. "Updated Sub-Document") and should NOT drive the current label.
    for (const it of normalized) {
      const label = it.label
      const labelLower = label.toLowerCase()
      const byOfficeUpper = String(it.byOffice || '').trim().toUpperCase()

      if (labelLower.includes('completed')) return { kind: 'completed', office: '' }
      if (labelLower.includes('returned')) return { kind: 'returned', office: 'END USER' }

      const mReceived = label.match(/received\s+by\s+([^(:]+?)(?:\(|:|$)/i)
      if (mReceived?.[1]) return { kind: 'received', office: String(mReceived[1]).trim().toUpperCase() }
      if (labelLower.startsWith('received by end user')) return { kind: 'received', office: 'END USER' }

      // Some labels are simply "Received" / "Received for ..."; fall back to byOffice.
      if (labelLower.startsWith('received') && byOfficeUpper) {
        return { kind: 'received', office: byOfficeUpper }
      }

      const mTransferred = label.match(/transferred\s+to\s+([^(:]+?)(?:\(|:|$)/i)
      if (mTransferred?.[1]) return { kind: 'transferred', office: String(mTransferred[1]).trim().toUpperCase() }
      if (labelLower.startsWith('transferred to end user')) return { kind: 'transferred', office: 'END USER' }
    }

    return { kind: '', office: '' }
  }

  const getSubDocActionLabel = (sub: any) => {
    const latest = getLatestMovementFromLogs(sub?.logs)
    if (latest.kind === 'completed') return 'Completed'
    if (latest.kind === 'returned') return 'Transferred to END USER'
    if (latest.kind === 'received' && latest.office) return `Received by ${latest.office}`
    if (latest.kind === 'transferred' && latest.office) return `Transferred to ${latest.office}`
    if (!latest.kind && latest.office) return `Transferred to ${latest.office}`

    const officeFromStatus = inferOfficeFromStatus(String(sub?.status || ''))
    return officeFromStatus ? `Transferred to ${officeFromStatus}` : 'Transferred'
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border/80 bg-card shadow-xs">
      <div className="overflow-x-auto">
        <table className="data-table w-full text-left text-sm border-collapse [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-b-0 [&_tbody_tr]:transition-colors [&_th]:h-10 [&_th]:whitespace-nowrap">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr className="border-b">
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Timestamp</th>
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Tracking #</th>
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Created By</th>
              <th className="px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Purpose</th>
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Documents</th>
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Amount</th>
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Supplier</th>
              {/* Ongoing tab: no Logs column */}
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {docs.map((doc) => {
              const isExpanded = expandedRows.has(doc.id)
              const hasSubDocs = Array.isArray(doc.subDocuments) && doc.subDocuments.length > 0
              const docStatus = String(doc?.status || "").toLowerCase()

              const deadlineStatus = (() => {
                const logs = Array.isArray(doc.logs) ? [...(doc.logs as any[])].reverse() : []
                const latestMovementLog = logs.find((l) => {
                  const label = String(l?.label || "").toLowerCase()
                  return (
                    label.startsWith("received") || label.startsWith("transferred") || label.startsWith("approved") ||
                    label.startsWith("completed") || label.includes("returned") || label.startsWith("discontinued")
                  )
                })
                if (!latestMovementLog || !String(latestMovementLog.label || "").toLowerCase().startsWith("received")) {
                  return { isExceeded: false, elapsedText: "", taskFromLabel: "", officeOfTask: "" }
                }
                const officeOfTaskRaw = String(latestMovementLog.byOffice || "").toUpperCase()
                const officeOfTask = resolveOfficeKey(officeOfTaskRaw, transferTasksByOffice)
                const label = String(latestMovementLog.label || "")
                const taskFromLabel =
                  (() => { const m = label.match(/received\s+for\s+(.+)$/i); return String(m?.[1] || "").trim() })() ||
                  (() => { const m = label.match(/received\s*(?:for\s*)?(.*)$/i); return String(m?.[1] || "").trim() })() ||
                  (() => { const match = label.match(/\(([^)]+)\)\s*$/); return match?.[1] ? String(match[1]).trim() : "" })()
                const startTime = new Date(String(latestMovementLog.createdAt)).getTime()
                const hasStartTime = Number.isFinite(startTime)
                const elapsedMs = hasStartTime ? Date.now() - startTime : 0
                const elapsedText = hasStartTime ? formatElapsedShort(elapsedMs) : ""
                if (officeOfTask && taskFromLabel) {
                  const officeTasks = (transferTasksByOffice[officeOfTask] || []).filter(t => !String(t?.status || '').toLowerCase().includes('archived'))
                  let taskInfo = officeTasks.find((t) => String(t?.task || "").trim().toLowerCase() === taskFromLabel.toLowerCase())
                  if (!taskInfo && taskFromLabel.length > 2) {
                    taskInfo = officeTasks.find((t) => {
                      const tName = String(t?.task || '').trim().toLowerCase()
                      const rName = taskFromLabel.toLowerCase()
                      return tName.includes(rName) || rName.includes(tName)
                    })
                  }
                  if (!taskInfo && officeTasks.length === 1) taskInfo = officeTasks[0]
                  if (taskInfo?.duration) {
                    const durationMs = parseDurationToMs(taskInfo.duration)
                    if (durationMs > 0 && hasStartTime) {
                      return { isExceeded: exceedsWorkingLimit(startTime, Date.now(), durationMs), elapsedText, taskFromLabel, officeOfTask }
                    }
                  }
                }
                return { isExceeded: false, elapsedText, taskFromLabel, officeOfTask }
              })()

              const rowClass = deadlineStatus.isExceeded ? "bg-destructive/8" : ""
              // hasReprocessed should only hide buttons while the reprocess-transfer is still pending
              // (i.e. the document hasn't been received back). Once status is 'ongoing' again it means
              // the cycle completed → show the action buttons normally.
              const hasReprocessed = (() => {
                if (docStatus !== "ongoing") return false
                const logsList2 = Array.isArray(doc.logs) ? [...doc.logs] : []
                // Find the last movement-type log
                const lastMovement = [...logsList2].reverse().find((l) => {
                  const lbl = String(l?.label || "").trim().toLowerCase()
                  return (
                    lbl.startsWith("received") ||
                    lbl.startsWith("transferred") ||
                    lbl.includes("returned") ||
                    lbl.includes("completed")
                  )
                })
                if (!lastMovement) return false
                // Only block if the most-recent movement is still a reprocess-transfer (not yet received back)
                const lastLbl = String(lastMovement?.label || "").trim().toLowerCase()
                return lastLbl.includes("reprocess") && lastLbl.startsWith("transferred")
              })()
              const allSubDocsTransferred =
                hasSubDocs &&
                Array.isArray(doc.subDocuments) &&
                doc.subDocuments.every((sub) => sub.status !== "returned" && sub.status !== "ongoing")
              const showActions =
                docStatus === "ongoing" && !hasReprocessed && (!hasSubDocs || allSubDocsTransferred)

              return (
                <Fragment key={doc.id}>
                  <tr
                    className={`hover:bg-muted/50 ${rowClass} ${hasSubDocs ? "cursor-pointer" : ""}`}
                    onClick={() => hasSubDocs && onToggleRow(doc.id)}
                  >
                    <td className="w-[1%] whitespace-nowrap px-3 py-3 text-xs text-muted-foreground whitespace-pre-line">{doc.timestamp}</td>
                    <td className="w-[1%] whitespace-nowrap px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        {hasSubDocs && (
                          <button type="button" className="rounded p-0.5 hover:bg-muted transition-colors" onClick={(e) => { e.stopPropagation(); onToggleRow(doc.id) }}>
                            {isExpanded ? <ChevronDown className="size-3 text-muted-foreground" /> : <ChevronRight className="size-3 text-muted-foreground" />}
                          </button>
                        )}
                        <FileText className="size-3.5 text-muted-foreground/75" />
                        <div className={`whitespace-nowrap text-xs font-semibold ${deadlineStatus.isExceeded ? "text-destructive" : "text-foreground"}`} title={`${doc.trackingNo}${deadlineStatus.isExceeded ? " (EXCEEDED DEADLINE)" : ""}`}>
                          {doc.trackingNo}
                          {deadlineStatus.elapsedText && <span className="ml-1 text-[10px] opacity-60 font-normal">({deadlineStatus.elapsedText})</span>}
                          {deadlineStatus.isExceeded && <span className="ml-1 animate-pulse">⚠️</span>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs font-medium text-foreground">{doc.createdBy}</td>
                    <td className="px-3 py-3 text-xs text-muted-foreground max-w-xs">
                      <p className="line-clamp-3">{doc.purpose}</p>
                    </td>
                    <td className="px-3 py-3 min-w-[140px]">
                      <div className="grid grid-cols-2 gap-1">
                        {doc.particulars.map((p, idx) =>
                          p.label === "PR" ? (
                            templatesOn.PR ? <button key={idx} type="button" onClick={() => onPreviewPR(doc)} className={`inline-flex items-center justify-center rounded px-1.5 py-1 text-[10px] font-medium text-white ${p.color} hover:opacity-90 focus:outline-none`}>{p.label}</button> : null
                          ) : p.label === "OBR" ? (
                            templatesOn.OBR ? <button key={idx} type="button" onClick={() => onPreviewOBR(doc)} className={`inline-flex items-center justify-center rounded px-1.5 py-1 text-[10px] font-medium text-white ${p.color} hover:opacity-90 focus:outline-none`}>{p.label}</button> : null
                          ) : (
                            <span key={idx} className={`inline-flex items-center justify-center rounded px-1.5 py-1 text-[10px] font-medium text-white ${p.color}`}>{p.label}</span>
                          )
                        )}
                        {Boolean(getMainDocSupplierInfo(doc).supplier) && (
                          templatesOn.DV ? (
                            <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onPreviewDV?.(doc) }}
                            className="inline-flex h-6 items-center rounded-md border bg-card px-2 text-[11px] font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus:outline-none"
                            title="Preview DV"
                          >
                            DV
                          </button>
                          ) : null
                        )}
                        {(() => {
                          const href = String(doc.driveLink || "").trim()
                          if (!href) return null
                          return (
                            <a
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center justify-center rounded border border-border bg-card px-1.5 py-1 text-[10px] font-semibold text-foreground/80 shadow-sm transition hover:bg-muted/50"
                              title="Open link"
                            >
                              Link
                            </a>
                          )
                        })()}
                        {(doc.status === "completed" || doc.status === "approved" || doc.status === "in-budget" || doc.status === "in-pto" || doc.status === "pending-gso" || doc.status === "pending-bac" || doc.status === "ongoing" || doc.status === "returned") && (
                          (() => {
                            const hasRoutingSlip = Boolean(String(doc.gsoRoutingSlip || "").trim())
                            return (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); onRoutingSlip?.(doc) }}
                                className={`col-span-2 inline-flex items-center justify-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium text-white whitespace-nowrap transition ${hasRoutingSlip ? "bg-success hover:bg-success/90" : "bg-input hover:bg-muted-foreground"}`}
                                title={hasRoutingSlip ? `Routing Slip: ${doc.gsoRoutingSlip}` : "No routing slip assigned yet"}
                              >
                                <Printer className="size-3" />
                                Routing Slip
                              </button>
                            )
                          })()
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs font-medium text-foreground">₱&nbsp;{formatPeso(doc.amount)}</td>
                    <td className="px-3 py-3 text-xs font-medium text-foreground whitespace-normal wrap-break-word">
                      {(() => {
                        const { supplier, amount: amt } = getMainDocSupplierInfo(doc)
                        if (supplier) {
                          return amt ? `${supplier} - ₱\u00A0${formatPeso(amt)}` : supplier
                        }
                        if (amt) {
                          return `₱\u00A0${formatPeso(amt)}`
                        }
                        if (!hasSubDocs) return "-"
                        const filled = (doc.subDocuments || []).filter((s) => s.supplier && String(s.supplier).trim() !== "").length
                        return `${filled}/${(doc.subDocuments || []).length}`
                      })()}
                    </td>
                    <td className="px-3 py-3 min-w-[160px]">
                      <div className="grid grid-cols-2 gap-1">
                        <HistoryButton size="sm" onClick={() => onHistoryModal(doc)} />
                        <button
                          type="button"
                          disabled={doc.returnToApprovalsRequested || actionBusyId === doc.id}
                          onClick={(e) => {
                            e.stopPropagation()
                            onRequestReturnToApprovals?.(doc)
                          }}
                          className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1 text-[10px] font-medium transition ${doc.returnToApprovalsRequested
                            ? 'bg-warning/12 text-warning border border-warning/40 cursor-not-allowed'
                            : 'bg-warning/10 text-warning hover:bg-warning/15 ring-1 ring-inset ring-warning/25'
                            }`}
                          title={doc.returnToApprovalsRequested ? `Return requested: ${doc.returnToApprovalsReason || 'Pending Admin review'}` : 'Request to return this document back to Approvals'}
                        >
                          <RotateCcw className="size-3" />
                          {doc.returnToApprovalsRequested ? 'Return Requested' : 'Request Return'}
                        </button>
                        {docStatus === "ongoing" && !hasReprocessed && (
                          <>
                            {isUpdateLocked?.(doc) ? (
                              <button type="button" disabled title={APPROVED_LOCK_MESSAGE} aria-label="Update (locked: request already approved)" className="inline-flex h-7 cursor-not-allowed items-center justify-center gap-1 whitespace-nowrap rounded-md border border-dashed bg-muted/50 px-2.5 text-xs font-medium text-muted-foreground">
                                <Lock className="size-3" />
                                Update
                              </button>
                            ) : (
                              <button type="button" onClick={() => onEditDoc(doc)} className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:pointer-events-none">Update</button>
                            )}

                            <button
                              type="button"
                              disabled={actionBusyId === doc.id || (hasSubDocs && !allSubDocsTransferred)}
                              onClick={() => onReprocessDoc(doc)}
                              className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40 disabled:pointer-events-none"
                              title={hasSubDocs && !allSubDocsTransferred ? "Transfer all sub-documents to next office first" : ""}
                            >
                              Reprocess
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === doc.id}
                              onClick={(e) => { e.stopPropagation(); onEditMainSupplier(doc) }}
                              className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:pointer-events-none"
                              title="Edit the supplier and amount of the main document"
                            >
                              Edit Details
                            </button>
                            <button type="button" disabled={actionBusyId === doc.id} onClick={() => onCancelDoc(doc)} className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors border-destructive/25 text-destructive hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50 disabled:pointer-events-none">Cancel</button>
                          </>
                        )}
                      </div>
                    </td>

                  </tr>

                  {isExpanded && doc.subDocuments?.map((sub, sidx) => {
                    const subStatus = String(sub?.status || "").trim().toLowerCase()

                    const subReceived =
                      subStatus === "completed" ||
                      isSubDocReceivedByEndUser(sub.logs as any, doc.logs as any, doc.status)
                    if (!subReceived) return null

                    const previousSubDocs = (doc.subDocuments || []).slice(0, sidx)
                    const prevAllTransferred = previousSubDocs.every((prev) => {
                      const ps = String(prev?.status || "").trim().toLowerCase()
                      return ps !== "returned" && ps !== "ongoing"
                    })
                    const isLocked = !prevAllTransferred

                    return (
                      <tr
                        key={`${doc.id}-sub-${sidx}`}
                        className={subStatus === "completed" ? "bg-success/8" : "bg-muted/50"}
                      >
                        <td
                          className={
                            subStatus === "completed"
                              ? "border-r border-success/25 px-3 py-2 text-[10px] font-semibold text-success"
                              : "border-r border-border px-3 py-2 text-[10px] text-muted-foreground/75"
                          }
                        >
                          SUB-DOCUMENT ({sidx + 1})
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2 pl-4">
                            <div className="h-1.5 w-1.5 rounded-full bg-input" />
                            <span className="text-xs font-medium text-foreground/80">{sub.trackingNo}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">Same as parent</td>
                        <td
                          className="px-3 py-2 text-xs italic text-muted-foreground whitespace-normal wrap-break-word"
                          title={String(sub.purpose || "")}
                        >
                          {sub.purpose}
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">-</td>
                        <td className="px-3 py-2 text-xs font-semibold text-foreground/80">₱&nbsp;{formatPeso(getSubDocAmount(doc, sidx))}</td>
                        <td
                          className="px-3 py-2 text-xs font-medium text-foreground/80 whitespace-normal wrap-break-word"
                          title={sub.supplier || ""}
                        >
                          {sub.supplier || "-"}
                        </td>
                        <td className="px-3 py-2 text-[10px] text-muted-foreground/75 italic">
                          {doc.status !== "approved" && doc.status !== "completed" && doc.status !== "discontinued" ? (
                            <div className="flex flex-wrap gap-1">
                              {subStatus === "completed" ? null : (
                                <button
                                  type="button"
                                  disabled={isLocked}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    onEditSubDoc(doc, sidx, sub)
                                  }}
                                  className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40 disabled:pointer-events-none"
                                  title={isLocked ? "Complete the previous sub-document first" : ""}
                                >
                                  Edit Details
                                </button>
                              )}

                              {sub.status === "returned" || sub.status === "ongoing" ? (
                                <button
                                  type="button"
                                  disabled={isLocked}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    onReprocessSubDoc(doc, sidx, sub)
                                  }}
                                  className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40 disabled:pointer-events-none"
                                  title={isLocked ? "Complete the previous sub-document first" : ""}
                                >
                                  {isLocked ? "🔒 Locked" : "Transfer to Next Office"}
                                </button>
                              ) : (
                                <span
                                  className="inline-flex h-6 max-w-[200px] items-center truncate rounded border border-info/25 bg-info/12 px-2 text-[10px] font-medium text-info"
                                  title={getSubDocActionLabel(sub)}
                                >
                                  {getSubDocActionLabel(sub)}
                                </span>
                              )}
                            </div>
                          ) : (
                            "Locked"
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </Fragment>
              )
            })}
            {docs.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-muted-foreground">No documents found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}