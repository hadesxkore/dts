import type { DocumentRow, DocumentLog } from "../../types/documentTypes"
import { getMainDocSupplierInfo } from "../../types/documentTypes"

type Props = {
  docs: DocumentRow[]
  onOpenLogsPreview: (doc: DocumentRow) => void
  formatPeso: (raw: string) => string
  formatLogLabelCompact: (log: DocumentLog) => string
  getReturnedTimestamp: (doc: DocumentRow) => string
}

export default function DiscontinuedTab({
  docs,
  onOpenLogsPreview,
  formatPeso,
  formatLogLabelCompact,
  getReturnedTimestamp,
}: Props) {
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
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Discontinued At</th>
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Logs</th>
              <th className="w-[1%] whitespace-nowrap px-3.5 py-3.5 text-xs font-medium text-muted-foreground">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {docs.map((doc) => {
              const hasSubDocs = Array.isArray(doc.subDocuments) && doc.subDocuments.length > 0

              return (
                <tr key={doc.id} className="hover:bg-muted/50 opacity-80">
                  <td className="w-[1%] whitespace-nowrap px-3 py-3 text-xs text-muted-foreground whitespace-pre-line">{doc.timestamp}</td>
                  <td className="w-[1%] whitespace-nowrap px-3 py-3">
                    <div className="flex items-center gap-1.5">
                      <div className="whitespace-nowrap text-xs font-semibold text-muted-foreground line-through">{doc.trackingNo}</div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs font-medium text-muted-foreground">{doc.createdBy}</td>
                  <td className="px-3 py-3 text-xs text-muted-foreground max-w-xs">
                    <p className="line-clamp-3">{doc.purpose}</p>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {doc.particulars.map((p, idx) => (
                        <span key={idx} className={`inline-flex h-6 items-center rounded-md border bg-card px-2 text-[11px] font-medium text-foreground shadow-xs transition-colors hover:bg-muted focus:outline-none opacity-60`}>{p.label}</span>
                      ))}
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
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs font-medium text-muted-foreground">₱&nbsp;{formatPeso(doc.amount)}</td>
                  <td className="px-3 py-3 text-xs font-medium text-muted-foreground whitespace-normal wrap-break-word">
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
                  <td className="px-3 py-3 text-xs text-muted-foreground">{getReturnedTimestamp(doc)}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col gap-1">
                      {doc.logs.slice(0, 3).map((log: DocumentLog, idx: number) => (
                        <span key={idx} className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium text-white opacity-80 ${log.color}`}>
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
                    <span className="inline-flex items-center rounded-full bg-destructive/12 px-2.5 py-1 text-[10px] font-semibold text-destructive">
                      Discontinued
                    </span>
                  </td>
                </tr>
              )
            })}
            {docs.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-sm text-muted-foreground">No discontinued documents.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
