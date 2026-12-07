import { useEnabledTemplates } from "@/lib/templateSettings"
import { Fragment } from "react"
import HistoryButton from "../../../components/HistoryButton"
import { FileText, ChevronDown, ChevronRight, Printer } from "lucide-react"
import { type DocumentRow, type DocumentLog, getSubDocAmount, getMainDocSupplierInfo } from "../../types/documentTypes"

type Props = {
  docs: DocumentRow[]
  expandedRows: Set<string>
  onToggleRow: (id: string) => void
  onPreviewPR: (doc: DocumentRow) => void
  onPreviewOBR: (doc: DocumentRow) => void
  onPreviewDV?: (doc: DocumentRow) => void
  onRoutingSlip?: (doc: DocumentRow) => void
  onHistoryModal: (doc: DocumentRow) => void
  onOpenLogsPreview: (doc: DocumentRow) => void
  formatPeso: (raw: string) => string
  formatLogLabelCompact: (log: DocumentLog) => string
}

export default function CompletedTab({
  docs,
  expandedRows,
  onToggleRow,
  onPreviewPR,
  onPreviewOBR,
  onPreviewDV,
  onRoutingSlip,
  onHistoryModal,
  onOpenLogsPreview,
  formatPeso,
  formatLogLabelCompact,
}: Props) {
  // Settings → Templates: a template switched off has its button hidden here.
  const templatesOn = useEnabledTemplates()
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
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Logs</th>
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {docs.map((doc) => {
              const isExpanded = expandedRows.has(doc.id)
              const hasSubDocs = Array.isArray(doc.subDocuments) && doc.subDocuments.length > 0

              return (
                <Fragment key={doc.id}>
                  <tr
                    className={`hover:bg-muted/50 ${hasSubDocs ? "cursor-pointer" : ""}`}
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
                        <div className="whitespace-nowrap text-xs font-semibold text-foreground">{doc.trackingNo}</div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs font-medium text-foreground">{doc.createdBy}</td>
                    <td className="px-3 py-3 text-xs text-muted-foreground max-w-xs">
                      <p className="line-clamp-3">{doc.purpose}</p>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {doc.particulars.map((p, idx) =>
                          p.label === "PR" ? (
                            templatesOn.PR ? <button key={idx} type="button" onClick={() => onPreviewPR(doc)} className={`inline-flex h-6 items-center rounded-md border bg-card px-2 text-[11px] font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus:outline-none`}>{p.label}</button> : null
                          ) : p.label === "OBR" ? (
                            templatesOn.OBR ? <button key={idx} type="button" onClick={() => onPreviewOBR(doc)} className={`inline-flex h-6 items-center rounded-md border bg-card px-2 text-[11px] font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus:outline-none`}>{p.label}</button> : null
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
                        {(doc.status === "completed" || doc.status === "approved" || doc.status === "in-budget" || doc.status === "in-pto" || doc.status === "pending-gso" || doc.status === "pending-bac" || doc.status === "ongoing" || doc.status === "returned") && (
                          (() => {
                            const hasRoutingSlip = Boolean(String(doc.gsoRoutingSlip || "").trim())
                            return (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); onRoutingSlip?.(doc) }}
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-white transition ${hasRoutingSlip ? "bg-success hover:bg-success/90" : "bg-input hover:bg-muted-foreground"}`}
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
                      {/* Completed docs: view history only, no mutations */}
                      <HistoryButton size="sm" onClick={() => onHistoryModal(doc)} />
                    </td>
                  </tr>

                  {isExpanded && doc.subDocuments?.map((sub, sidx) => {
                    const subDocRow: DocumentRow = {
                      ...doc,
                      trackingNo: sub.trackingNo,
                      purpose: sub.purpose,
                      amount: sub.amount,
                      supplier: sub.supplier,
                      status: sub.status,
                      logs: sub.logs,
                      subDocuments: [],
                    }

                    return (
                      <tr key={`${doc.id}-sub-${sidx}`} className="bg-success/8">
                        <td className="px-3 py-2 text-[10px] font-semibold text-success">SUB-DOCUMENT ({sidx + 1})</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2 pl-4">
                            <div className="w-1.5 h-1.5 rounded-full bg-success/70" />
                            <span className="text-xs font-medium text-foreground/80">{sub.trackingNo}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">Same as parent</td>
                        <td className="px-3 py-2 text-xs text-muted-foreground italic">{sub.purpose}</td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">-</td>
                        <td className="px-3 py-2 text-xs font-semibold text-foreground/80">₱&nbsp;{formatPeso(getSubDocAmount(doc, sidx))}</td>
                        <td className="px-3 py-2 text-xs font-medium text-foreground/80" title={sub.supplier || ""}>{sub.supplier || "-"}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-col gap-1">
                            {(sub.logs || []).slice(0, 3).map((log, lidx) => (
                              <span key={lidx} title={(sub.logs || []).map((l) => l.label).filter(Boolean).join("\n")} className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-medium text-white ${log.color || "bg-info"}`}>
                                {formatLogLabelCompact(log)}
                              </span>
                            ))}
                            {(sub.logs || []).length > 3 ? (
                              <button type="button" onClick={(e) => { e.stopPropagation(); onOpenLogsPreview(subDocRow) }} className="text-left text-[10px] font-medium text-muted-foreground hover:text-foreground/80">
                                +{(sub.logs || []).length - 3} more
                              </button>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <HistoryButton size="sm" onClick={(e) => { e.stopPropagation(); onHistoryModal(subDocRow) }} />
                        </td>
                      </tr>
                    )
                  })}
                </Fragment>
              )
            })}
            {docs.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-sm text-muted-foreground">No documents found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
