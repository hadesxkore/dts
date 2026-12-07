import { useEnabledTemplates } from "@/lib/templateSettings"
import { Fragment, useState } from "react"
import { exceedsWorkingLimit } from "@/lib/workingTime"
import { FileText, History, ChevronDown, ChevronRight, Printer, Lock } from "lucide-react"
import { APPROVED_LOCK_MESSAGE } from "../../../utils/documentLock"
import { type DocumentRow, type DocumentParticular, type DocumentLog, getSubDocAmount, getMainDocSupplierInfo } from "../../types/documentTypes"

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
  if (taskMap[upper] !== undefined) return upper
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
  onOpenLogsModal: (doc: DocumentRow) => void
  onOpenLogsPreview: (doc: DocumentRow) => void
  onEditDoc: (doc: DocumentRow) => void
  isUpdateLocked?: (doc: DocumentRow) => boolean
  onCancelDoc: (doc: DocumentRow) => void
  onTransfer: (doc: DocumentRow) => void
  onRoutingSlip: (doc: DocumentRow) => void
  formatPeso: (raw: string) => string
  formatLogLabelCompact: (log: DocumentLog) => string
  hasTransferredLog: (doc: DocumentRow) => boolean
  hasApprovedByOffice: (doc: DocumentRow, office: string) => boolean
  parseDurationToMs: (s: string) => number
  formatElapsedShort: (ms: number) => string
}

const ROUTING_SLIP_OPTIONS = [
  "IT AND EQUIPMENT",
  "MEALS AND EVENTS",
  "GOODS & SERVICES",
  "REPAIR & MAINTENANCE OF MOTOR VEHICLES AND EQUIPMENT",
]

export default function PreValidationTab({
  docs,
  expandedRows,
  actionBusyId,
  transferTasksByOffice,
  onToggleRow,
  onPreviewPR,
  onPreviewOBR,
  onPreviewDV,
  onPreviewPO,
  onOpenLogsModal,
  onOpenLogsPreview,
  onEditDoc,
  isUpdateLocked,
  onCancelDoc,
  onTransfer,
  onRoutingSlip,
  formatPeso,
  formatLogLabelCompact,
  hasTransferredLog,
  hasApprovedByOffice,
  parseDurationToMs,
  formatElapsedShort,
}: Props) {
  // Settings → Templates: a template switched off has its button hidden here.
  const templatesOn = useEnabledTemplates()
  const handleOpenRoutingSlip = (doc: DocumentRow) => {
    onRoutingSlip(doc)
  }

  return (
    <>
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
                <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Source of Funds</th>
                <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Amount</th>
                <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Supplier</th>
                <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Logs</th>
                <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {docs.map((doc) => {
                const isExpanded = expandedRows.has(doc.id)
                const hasSubDocs = Array.isArray(doc.subDocuments) && doc.subDocuments.length > 0

                // Deadline status computation
                const deadlineStatus = (() => {
                  const logs = Array.isArray(doc.logs) ? [...(doc.logs as any[])].reverse() : []
                  const latestMovementLog = logs.find((l) => {
                    const label = String(l?.label || "").toLowerCase()
                    return (
                      label.startsWith("received") ||
                      label.startsWith("transferred") ||
                      label.startsWith("approved") ||
                      label.startsWith("completed") ||
                      label.includes("returned") ||
                      label.startsWith("discontinued")
                    )
                  })
                  if (!latestMovementLog || !String(latestMovementLog.label || "").toLowerCase().startsWith("received")) {
                    return { isExceeded: false, elapsedText: "", taskFromLabel: "", officeOfTask: "" }
                  }
                  const officeOfTaskRaw = String(latestMovementLog.byOffice || "").toUpperCase()
                  const officeOfTask = resolveOfficeKey(officeOfTaskRaw, transferTasksByOffice)
                  const label = String(latestMovementLog.label || "")
                  const taskFromLabel =
                    (() => {
                      const m = label.match(/received\s+for\s+(.+)$/i)
                      return String(m?.[1] || "").trim()
                    })() ||
                    (() => {
                      const m = label.match(/received\s*(?:for\s*)?(.*)$/i)
                      return String(m?.[1] || "").trim()
                    })() ||
                    (() => {
                      const match = label.match(/\(([^)]+)\)\s*$/)
                      return match?.[1] ? String(match[1]).trim() : ""
                    })()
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

                const prEnabled = doc.particulars.some((p) => p.label === "PR")
                const obrEnabled = doc.particulars.some((p) => p.label === "OBR")
                const fundLower = String(doc.fund || "").trim().toLowerCase()
                const isTrustFund = Boolean(fundLower) && fundLower.includes("trust")
                const gsoApproved = hasApprovedByOffice(doc, "gso")
                const alreadyTransferred = hasTransferredLog(doc)

                const canTransferBudget =
                  !alreadyTransferred && !isTrustFund && obrEnabled && gsoApproved

                const canTransferPto =
                  !alreadyTransferred && gsoApproved && (isTrustFund || !obrEnabled)

                const hasRoutingSlip = Boolean(String(doc.gsoRoutingSlip || "").trim())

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
                            <button
                              type="button"
                              className="rounded p-0.5 hover:bg-muted transition-colors"
                              onClick={(e) => { e.stopPropagation(); onToggleRow(doc.id) }}
                            >
                              {isExpanded ? <ChevronDown className="size-3 text-muted-foreground" /> : <ChevronRight className="size-3 text-muted-foreground" />}
                            </button>
                          )}
                          <FileText className="size-3.5 text-muted-foreground/75" />
                          <div
                            className={`whitespace-nowrap text-xs font-semibold ${deadlineStatus.isExceeded ? "text-destructive" : "text-foreground"}`}
                            title={`${doc.trackingNo}${deadlineStatus.isExceeded ? " (EXCEEDED DEADLINE)" : ""}${deadlineStatus.taskFromLabel ? ` - Task: ${deadlineStatus.taskFromLabel} at ${deadlineStatus.officeOfTask}` : ""}`}
                          >
                            {doc.trackingNo}
                            {deadlineStatus.elapsedText && (
                              <span className="ml-1 text-[10px] opacity-60 font-normal">({deadlineStatus.elapsedText})</span>
                            )}
                            {deadlineStatus.isExceeded && <span className="ml-1 animate-pulse">⚠️</span>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs font-medium text-foreground">{doc.createdBy}</td>
                      <td className="px-3 py-3 text-xs text-muted-foreground max-w-xs">
                        <p className="line-clamp-3">{doc.purpose}</p>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1 flex-nowrap overflow-x-auto">
                          {doc.particulars.map((p: DocumentParticular, idx: number) =>
                            p.label === "PR" ? (
                              templatesOn.PR ? <button key={idx} type="button" onClick={() => onPreviewPR(doc)} className={`inline-flex h-6 items-center rounded-md border bg-card px-2 text-[11px] font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus:outline-none`} title="Preview PR">{p.label}</button> : null
                            ) : p.label === "OBR" ? (
                              templatesOn.OBR ? <button key={idx} type="button" onClick={() => onPreviewOBR(doc)} className={`inline-flex h-6 items-center rounded-md border bg-card px-2 text-[11px] font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus:outline-none`} title="Preview OBR">{p.label}</button> : null
                            ) : (
                              <span key={idx} className={`inline-flex h-6 items-center rounded-md border bg-card px-2 text-[11px] font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus:outline-none`}>{p.label}</span>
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
                                className="inline-flex h-6 items-center rounded-md border bg-card px-2 text-[11px] font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus:outline-none"
                                title="Open link"
                              >
                                Link
                              </a>
                            )
                          })()}
                          {/* Routing Slip button in particulars column */}
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleOpenRoutingSlip(doc) }}
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-white whitespace-nowrap transition ${hasRoutingSlip ? "bg-success hover:bg-success/90" : "bg-input hover:bg-muted-foreground"}`}
                            title={hasRoutingSlip ? `Routing Slip: ${doc.gsoRoutingSlip}` : "No routing slip assigned yet"}
                          >
                            <Printer className="size-3" />
                            Routing Slip
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-foreground/80">
                        {String(doc.fund || "").trim() || <span className="text-muted-foreground/75">—</span>}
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
                          const total = (doc.subDocuments || []).length
                          return `${filled}/${total}`
                        })()}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col gap-1">
                          {doc.logs.slice(0, 3).map((log: DocumentLog, idx: number) => (
                            <span key={idx} title={doc.logs.map((l) => l.label).filter(Boolean).join("\n")} className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium text-white ${log.color}`}>
                              {formatLogLabelCompact(log)}
                            </span>
                          ))}
                          {doc.logs.length > 3 ? (
                            <button type="button" onClick={() => onOpenLogsPreview(doc)} className="text-left text-[10px] font-medium text-muted-foreground hover:text-foreground/80">
                              +{doc.logs.length - 3} more
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {(canTransferBudget || canTransferPto) && (
                            <button type="button" disabled={actionBusyId === doc.id} onClick={() => onTransfer(doc)} className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:pointer-events-none">
                              Transfer
                            </button>
                          )}
                          <button type="button" onClick={() => onOpenLogsModal(doc)} className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:pointer-events-none">
                            <History className="size-3" />
                            Review Logs
                          </button>
                          {!alreadyTransferred && (isUpdateLocked?.(doc) ? (
                            <button type="button" disabled title={APPROVED_LOCK_MESSAGE} aria-label="Update (locked: request already approved)" className="inline-flex h-7 cursor-not-allowed items-center justify-center gap-1 whitespace-nowrap rounded-md border border-dashed bg-muted/50 px-2.5 text-xs font-medium text-muted-foreground">
                              <Lock className="size-3" />
                              Update
                            </button>
                          ) : (
                            <button type="button" onClick={() => onEditDoc(doc)} className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:pointer-events-none">
                              Update
                            </button>
                          ))}
                          {!alreadyTransferred && !hasApprovedByOffice(doc, "gso") && (
                            <button type="button" disabled={actionBusyId === doc.id} onClick={() => onCancelDoc(doc)} className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors border-destructive/25 text-destructive hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50 disabled:pointer-events-none">
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Sub-document rows */}
                    {isExpanded && doc.subDocuments?.map((sub, sidx) => (
                      <tr
                        key={`${doc.id}-sub-${sidx}`}
                        className={String(sub?.status || "").trim().toLowerCase() === "completed" ? "bg-success/8" : "bg-muted/50"}
                      >
                        <td className={String(sub?.status || "").trim().toLowerCase() === "completed" ? "border-r border-success/25 px-3 py-2 text-[10px] font-semibold text-success" : "border-r border-border px-3 py-2 text-[10px] text-muted-foreground/75"}>
                          SUB-DOCUMENT ({sidx + 1})
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2 pl-4">
                            <div className="w-1.5 h-1.5 rounded-full bg-input" />
                            <span className="text-xs font-medium text-foreground/80">{sub.trackingNo}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">Same as parent</td>
                        <td className="px-3 py-2 text-xs text-muted-foreground italic">{sub.purpose}</td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">-</td>
                        <td className="px-3 py-2 text-xs font-semibold text-foreground/80">₱&nbsp;{formatPeso(getSubDocAmount(doc, sidx))}</td>
                        <td className="px-3 py-2 text-xs font-medium text-foreground/80 whitespace-normal wrap-break-word" title={sub.supplier || ""}>{sub.supplier || "-"}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {(sub.logs || []).slice(0, 1).map((log, lidx) => (
                              <span key={lidx} className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-medium text-white ${log.color || "bg-info"}`}>{log.label}</span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-[10px] text-muted-foreground/75 italic">
                          <span className="text-muted-foreground/75">—</span>
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                )
              })}
              {docs.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-sm text-muted-foreground">No documents found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Redundant Routing Slip Modal removed - handled by parent */}
    </>
  )
}