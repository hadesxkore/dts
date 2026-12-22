import { useCallback, useEffect, useState, type ReactNode } from "react"
import {
  ArrowRightLeft,
  CircleCheck,
  CircleX,
  FileCheck2,
  FileText,
  Inbox,
  LoaderCircle,
  Printer,
  RefreshCw,
  SearchX,
  Send,
  Undo2,
} from "lucide-react"
import API_URL from "../lib/api"
import { toOfficeAcronym } from "../utils/officeAcronym"
import DocumentJourney from "../components/DocumentJourney"
import { buildJourney } from "../lib/documentJourney"

type TimelineAction = "submitted" | "received" | "approved" | "returned" | "transferred" | "completed" | "discontinued" | "update"

type TrackingData = {
  trackingNo: string
  purpose: string
  requestingOffice: string
  documents: string[]
  status: string
  statusLabel: string
  currentLocation: string
  dateFiled: string | null
  lastUpdated: string | null
  timeline: Array<{ action: TimelineAction; label: string; remarks: string; office: string; at: string | null }>
  retrievedAt: string
}

const ACTION_META: Record<TimelineAction, { label: string; dot: string; text: string; icon: ReactNode }> = {
  submitted: { label: "Submitted", dot: "bg-info", text: "text-info", icon: <Send className="size-3" /> },
  received: { label: "Received", dot: "bg-info", text: "text-info", icon: <Inbox className="size-3" /> },
  approved: { label: "Approved", dot: "bg-success", text: "text-success", icon: <CircleCheck className="size-3" /> },
  returned: { label: "Returned", dot: "bg-destructive", text: "text-destructive", icon: <Undo2 className="size-3" /> },
  transferred: { label: "Transferred", dot: "bg-primary", text: "text-primary", icon: <ArrowRightLeft className="size-3" /> },
  completed: { label: "Completed", dot: "bg-success", text: "text-success", icon: <FileCheck2 className="size-3" /> },
  discontinued: { label: "Discontinued", dot: "bg-muted-foreground", text: "text-muted-foreground", icon: <CircleX className="size-3" /> },
  update: { label: "Update", dot: "bg-muted-foreground", text: "text-muted-foreground", icon: <FileText className="size-3" /> },
}

function statusTone(status: string) {
  const s = status.toLowerCase()
  if (s === "completed" || s === "approved") return { strip: "bg-success", pill: "bg-success/10 text-success ring-success/25" }
  if (s === "returned" || s === "for-revision") return { strip: "bg-destructive", pill: "bg-destructive/10 text-destructive ring-destructive/25" }
  if (s === "discontinued") return { strip: "bg-muted-foreground", pill: "bg-muted text-muted-foreground ring-border" }
  if (s.startsWith("pending") || s === "ready-transfer") return { strip: "bg-warning", pill: "bg-warning/12 text-warning ring-warning/25" }
  return { strip: "bg-info", pill: "bg-info/10 text-info ring-info/25" }
}

const fmtDate = (v: string | null) => {
  if (!v) return "—"
  const d = new Date(v)
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—"
}
const fmtTime = (v: string | null) => {
  if (!v) return ""
  const d = new Date(v)
  return Number.isFinite(d.getTime()) ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: true }) : ""
}
const fmtDateTime = (v: string | null) => (v ? `${fmtDate(v)} · ${fmtTime(v)}` : "—")

function Row({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline gap-2 text-xs">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="mb-1 min-w-4 flex-1 border-b border-dotted border-border" aria-hidden="true" />
      <span className={`max-w-[62%] text-right font-medium text-foreground wrap-break-word ${mono ? "font-mono" : ""}`}>{children}</span>
    </div>
  )
}

function TearLine() {
  return (
    <div className="relative h-5" aria-hidden="true">
      <span className="absolute -left-2.5 top-1/2 size-5 -translate-y-1/2 rounded-full bg-muted" />
      <span className="absolute -right-2.5 top-1/2 size-5 -translate-y-1/2 rounded-full bg-muted" />
      <div className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-border" />
    </div>
  )
}

/**
 * Public page opened by scanning the QR code on a PR / OBR form.
 * Shows the document's routing history as a receipt. No login required.
 */
export default function PublicTrackingPage({ trackingNo }: { trackingNo: string }) {
  const [data, setData] = useState<TrackingData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ code: number; message: string } | null>(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch(`${API_URL}/public/track/${encodeURIComponent(trackingNo)}`)
      if (!res.ok) {
        let message = "Unable to load the document history."
        try {
          message = ((await res.json()) as { message?: string })?.message || message
        } catch {
          // keep default
        }
        setError({ code: res.status, message })
        setData(null)
        return
      }
      setData((await res.json()) as TrackingData)
    } catch {
      setError({ code: 0, message: "Unable to connect. Please check your internet connection and try again." })
    } finally {
      setLoading(false)
    }
  }, [trackingNo])

  useEffect(() => {
    document.title = `Tracking ${trackingNo} · Bataan DTS`
    void load()
  }, [load, trackingNo])

  const tone = statusTone(data?.status || "")
  const timeline = data ? [...data.timeline].reverse() : [] // newest first

  return (
    <div className="min-h-dvh bg-muted px-4 py-8 print:bg-white print:py-0">
      <div className="mx-auto w-full max-w-[420px]">
        {/* Brand */}
        <div className="mb-4 flex items-center justify-center gap-2 print:hidden">
          <img src="/images/1bataan-logo.png" alt="" className="size-8 object-contain" />
          <div className="text-center leading-tight">
            <div className="text-sm font-semibold text-foreground">Bataan Document Tracking System</div>
            <div className="text-[11px] text-muted-foreground">Provincial Government of Bataan</div>
          </div>
        </div>

        <div className="drop-shadow-xl print:drop-shadow-none">
          <div className="relative overflow-hidden rounded-t-2xl bg-card">
            <div className={`h-1.5 w-full ${loading || error ? "bg-border" : tone.strip}`} />

            {loading && !data ? (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <LoaderCircle className="size-8 animate-spin text-muted-foreground" />
                <p className="mt-3 text-sm text-muted-foreground">Retrieving document history…</p>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center px-6 py-14 text-center">
                <span className="inline-flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                  <SearchX className="size-7" />
                </span>
                <h1 className="mt-4 text-lg font-semibold text-foreground">
                  {error.code === 404 ? "Document Not Found" : "Something went wrong"}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">{error.message}</p>
                <p className="mt-3 rounded-full border border-dashed border-border px-3 py-1 font-mono text-xs text-muted-foreground">
                  {trackingNo}
                </p>
                {error.code !== 404 ? (
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    <RefreshCw className="size-4" />
                    Try again
                  </button>
                ) : null}
              </div>
            ) : data ? (
              <>
                {/* Header */}
                <div className="px-6 pb-5 pt-6 text-center">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">Document History</div>
                  <div className="mt-2 font-mono text-lg font-bold tracking-tight text-foreground">{data.trackingNo}</div>
                  <span className={`mt-3 inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ring-1 ring-inset ${tone.pill}`}>
                    <span className="size-1.5 rounded-full bg-current" />
                    {data.statusLabel}
                  </span>
                  <div className="mt-2 text-xs text-muted-foreground">
                    Currently at <span className="font-semibold text-foreground">{toOfficeAcronym(data.currentLocation) || "—"}</span>
                  </div>
                </div>

                <TearLine />

                {/* Details */}
                <div className="space-y-2.5 px-6 py-4">
                  <Row label="Requesting Office">
                    <span title={data.requestingOffice}>{toOfficeAcronym(data.requestingOffice) || "—"}</span>
                  </Row>
                  {data.documents.length ? <Row label="Documents">{data.documents.join(" · ")}</Row> : null}
                  <Row label="Date Filed">{fmtDateTime(data.dateFiled)}</Row>
                  <Row label="Last Updated">{fmtDateTime(data.lastUpdated)}</Row>
                  {data.purpose ? (
                    <div className="pt-1 text-xs">
                      <div className="text-muted-foreground">Purpose</div>
                      <p className="mt-0.5 line-clamp-4 text-foreground/90">{data.purpose}</p>
                    </div>
                  ) : null}
                </div>

                <div className="mx-6 border-t border-dashed border-border" />

                {/* Progress tracker: offices it has been with, and where it is now */}
                <div className="px-6 py-4">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Progress</div>
                  <DocumentJourney
                    journey={buildJourney({
                      logs: data.timeline.map((l) => ({ label: l.label, office: l.office, at: l.at })),
                      status: data.status,
                      requestingOffice: data.requestingOffice,
                      createdAt: data.dateFiled,
                    })}
                    requesterLabel={toOfficeAcronym(data.requestingOffice) || undefined}
                  />
                </div>

                <div className="mx-6 border-t border-dashed border-border" />

                {/* Timeline */}
                <div className="px-6 py-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Routing History</span>
                    <span className="text-[11px] text-muted-foreground">
                      {data.timeline.length} {data.timeline.length === 1 ? "entry" : "entries"}
                    </span>
                  </div>
                  {timeline.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">No activity has been recorded yet.</p>
                  ) : (
                    <ol className="relative space-y-4">
                      <span className="absolute bottom-2 left-[11px] top-2 w-px bg-border" aria-hidden="true" />
                      {timeline.map((t, i) => {
                        const meta = ACTION_META[t.action] || ACTION_META.update
                        return (
                          <li key={i} className="relative flex gap-3">
                            <span
                              className={`relative z-10 mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-white ring-4 ring-card ${meta.dot}`}
                            >
                              {meta.icon}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className={`text-xs font-semibold ${meta.text}`}>
                                  {meta.label}
                                  {t.office ? <span className="font-medium text-foreground"> · {toOfficeAcronym(t.office)}</span> : null}
                                </span>
                                <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">{fmtTime(t.at)}</span>
                              </div>
                              <div className="text-[10px] text-muted-foreground">{fmtDate(t.at)}</div>
                              {t.remarks ? (
                                <p className="mt-1 rounded-md bg-muted/60 px-2 py-1 text-[11px] leading-snug text-foreground/80 wrap-break-word">
                                  {t.remarks}
                                </p>
                              ) : null}
                            </div>
                          </li>
                        )
                      })}
                    </ol>
                  )}
                </div>

                <div className="mx-6 border-t border-dashed border-border" />

                {/* Footer */}
                <div className="px-6 pb-5 pt-4 text-center">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground/80">System-generated record</div>
                  <div className="mt-1 text-[10px] text-muted-foreground">Retrieved {fmtDateTime(data.retrievedAt)}</div>
                  <div className="mt-4 flex gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => void load()}
                      disabled={loading}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-input bg-card text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-60"
                    >
                      <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
                      Refresh
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
                    >
                      <Printer className="size-4" />
                      Print
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </div>

          {/* Scalloped receipt edge */}
          <div
            aria-hidden="true"
            className="h-3 w-full"
            style={{
              backgroundImage: "radial-gradient(circle at 8px 0, var(--card) 8px, transparent 8.5px)",
              backgroundSize: "16px 12px",
              backgroundRepeat: "repeat-x",
            }}
          />
        </div>

        <p className="mt-6 text-center text-[11px] text-muted-foreground print:hidden">
          Scanned from the QR code on a PR / OBR form. Sign in to DTS for full details.
        </p>
      </div>
    </div>
  )
}
