import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import {
  ArrowRightLeft,
  Ban,
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Inbox,
  LoaderCircle,
  PackageOpen,
  Printer,
  RefreshCw,
  Undo2,
  XCircle,
} from "lucide-react"
import API_URL from "../../lib/api"
import { toast } from "../../lib/toast"
import { toOfficeAcronym } from "../../utils/officeAcronym"
import { DateSelector, Segmented } from "../../components/reports/reportShared"
import OfficePicker, { type OfficeOption } from "../../components/reports/OfficePicker"
import {
  dateSelectionParams,
  escapeHtml,
  formatDay,
  formatPeso,
  periodLabelFor,
  validateDateSelection,
  type DateMode,
  type ReportPeriodProps,
} from "../../components/reports/reportUtils"

/* ------------------------------------------------------------------ types */

type Action = "received" | "transferred" | "approved" | "returned" | "completed" | "discontinued"

type DocAction = { type: Action; label: string; byUser: string; at: string; date: string }

type HandledDocument = {
  id: string
  trackingNo: string
  prNo: string
  obrNo: string
  purpose: string
  fund: string
  amount: number
  status: string
  currentLocation: string
  requestingOffice: string
  lastActionDate: string
  actions: DocAction[]
}

type OfficeSummary = {
  office: string
  documentsHandled: number
  totalActions: number
  totalAmount: number
  counts: Record<Action, number>
  documents: HandledDocument[]
}

type ProcurementResponse = {
  mode: DateMode
  days: string[]
  selectedOffices: string[]
  offices: OfficeSummary[]
  totals: { documentsHandled: number; totalActions: number; totalAmount: number; counts: Record<Action, number> }
  generatedAt: string
}

/* ---------------------------------------------------------------- consts */

const ACTIONS: Action[] = ["received", "transferred", "approved", "returned", "completed", "discontinued"]

const ACTION_META: Record<Action, { label: string; badge: string; bar: string; tone: string; icon: ReactNode }> = {
  received: { label: "Received", badge: "bg-info/10 text-info ring-info/25", bar: "bg-info", tone: "bg-info/10 text-info", icon: <Inbox className="size-4" /> },
  transferred: { label: "Transferred", badge: "bg-primary/10 text-primary ring-primary/25", bar: "bg-primary", tone: "bg-primary/10 text-primary", icon: <ArrowRightLeft className="size-4" /> },
  approved: { label: "Approved", badge: "bg-success/10 text-success ring-success/25", bar: "bg-success", tone: "bg-success/10 text-success", icon: <BadgeCheck className="size-4" /> },
  returned: { label: "Returned", badge: "bg-warning/12 text-warning ring-warning/25", bar: "bg-warning", tone: "bg-warning/12 text-warning", icon: <Undo2 className="size-4" /> },
  completed: { label: "Completed", badge: "bg-foreground/[0.07] text-foreground ring-foreground/20", bar: "bg-foreground/70", tone: "bg-foreground/[0.07] text-foreground", icon: <CheckCheck className="size-4" /> },
  discontinued: { label: "Discontinued", badge: "bg-destructive/10 text-destructive ring-destructive/25", bar: "bg-destructive", tone: "bg-destructive/10 text-destructive", icon: <Ban className="size-4" /> },
}

type DetailFilter = "all" | Action

/* -------------------------------------------------------- small pieces */

function ActionStat({ action, value }: { action: Action; value: number }) {
  const meta = ACTION_META[action]
  return (
    <div className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{meta.label}</span>
        <span className={`inline-flex size-8 items-center justify-center rounded-lg ${meta.tone}`}>{meta.icon}</span>
      </div>
      <div className="mt-2 text-3xl font-semibold leading-none tracking-tight tabular-nums text-foreground">{value}</div>
    </div>
  )
}

/** Stacked bar: share of each kind of action an office took. */
function ActionBar({ counts, total }: { counts: Record<Action, number>; total: number }) {
  if (!total) return <div className="h-2 rounded-full bg-muted" />
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-muted" title={ACTIONS.map((a) => `${ACTION_META[a].label}: ${counts[a]}`).join(" · ")}>
      {ACTIONS.map((a) => (counts[a] ? <div key={a} className={ACTION_META[a].bar} style={{ width: `${(counts[a] / total) * 100}%` }} /> : null))}
    </div>
  )
}

/* ------------------------------------------------------------------ page */

/** Procurement report: what each procurement office did with documents on the selected date(s). */
export default function ProcurementReport({ dates, setDates, pendingDate, setPendingDate }: ReportPeriodProps) {
  const [officeOptions, setOfficeOptions] = useState<OfficeOption[]>([])
  const [officesLoading, setOfficesLoading] = useState(false)
  const [officeSearch, setOfficeSearch] = useState("")
  const [selectedOffices, setSelectedOffices] = useState<string[]>([])

  const [report, setReport] = useState<ProcurementResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [hideIdleOffices, setHideIdleOffices] = useState(true)
  const [officeFilter, setOfficeFilter] = useState<Record<string, DetailFilter>>({})

  const selectionError = validateDateSelection(dates)

  /* ------------------------------------------------------------ data */
  useEffect(() => {
    ;(async () => {
      try {
        setOfficesLoading(true)
        const token = localStorage.getItem("token")
        const res = await fetch(`${API_URL}/reports/admin/offices?kind=procurement`, { headers: { Authorization: `Bearer ${token}` } })
        if (!res.ok) throw new Error()
        const data = (await res.json()) as { offices?: OfficeOption[] }
        setOfficeOptions(Array.isArray(data.offices) ? data.offices : [])
      } catch {
        toast.error("Unable to load the office list.")
      } finally {
        setOfficesLoading(false)
      }
    })()
  }, [])

  // Only the newest request may update the page (answers can arrive out of order).
  const requestSeq = useRef(0)

  const generate = useCallback(async () => {
    if (selectionError) {
      toast.error(selectionError)
      return
    }
    const seq = ++requestSeq.current
    try {
      setLoading(true)
      setError(null)
      const params = dateSelectionParams(dates)
      if (selectedOffices.length) params.set("offices", selectedOffices.join(","))
      const token = localStorage.getItem("token")
      const res = await fetch(`${API_URL}/reports/admin/procurement-summary?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        const msg = await res
          .json()
          .then((d: { message?: string }) => d?.message || "")
          .catch(() => "")
        throw new Error(msg || "Failed to generate the report.")
      }
      const data = (await res.json()) as ProcurementResponse
      if (seq !== requestSeq.current) return
      setReport(data)
      setOfficeFilter({})
    } catch (e) {
      if (seq !== requestSeq.current) return
      setError(e instanceof Error ? e.message : "Failed to generate the report.")
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [dates, selectedOffices, selectionError])

  // The report follows the filters: regenerate shortly after the period or offices change.
  useEffect(() => {
    if (selectionError) return
    const t = setTimeout(() => void generate(), 350)
    return () => clearTimeout(t)
  }, [generate, selectionError])

  /* --------------------------------------------------------- derived */
  const filteredOfficeOptions = useMemo(() => {
    const q = officeSearch.trim().toLowerCase()
    if (!q) return officeOptions
    return officeOptions.filter((o) => o.name.toLowerCase().includes(q) || o.description.toLowerCase().includes(q))
  }, [officeOptions, officeSearch])

  const visibleOffices = useMemo(() => {
    const list = report?.offices ?? []
    return hideIdleOffices ? list.filter((o) => o.documentsHandled > 0) : list
  }, [report, hideIdleOffices])

  const periodLabel = report ? periodLabelFor(report.mode, report.days) : ""
  const officesLabel = report
    ? report.selectedOffices.length === 0
      ? "All procurement offices"
      : report.selectedOffices.length === 1
        ? report.selectedOffices[0]
        : `${report.selectedOffices.length} offices`
    : ""

  const toggleOffice = (name: string) =>
    setSelectedOffices((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]))

  /* ---------------------------------------------------------- output */
  const actionText = (d: HandledDocument) => d.actions.map((a) => `${ACTION_META[a.type].label} (${formatDay(a.date)})`).join(", ")

  const printReport = () => {
    if (!report) return
    const w = window.open("", "_blank", "width=1100,height=800")
    if (!w) {
      toast.error("Please allow pop-ups to print the report.")
      return
    }
    const summaryRows = visibleOffices
      .map(
        (o, i) =>
          `<tr><td>${i + 1}</td><td>${escapeHtml(o.office)}</td>${ACTIONS.map((a) => `<td class="num">${o.counts[a]}</td>`).join("")}<td class="num"><b>${o.documentsHandled}</b></td><td class="num">${escapeHtml(formatPeso(o.totalAmount))}</td></tr>`
      )
      .join("")
    const sections = visibleOffices
      .filter((o) => o.documents.length)
      .map((o) => {
        const rows = o.documents
          .map(
            (d, i) =>
              `<tr><td>${i + 1}</td><td class="mono">${escapeHtml(d.trackingNo)}</td><td>${escapeHtml(d.requestingOffice)}</td><td>${escapeHtml(d.purpose)}</td><td>${escapeHtml(actionText(d))}</td><td style="white-space:nowrap">${escapeHtml(d.currentLocation)}</td><td class="num">${escapeHtml(formatPeso(d.amount))}</td></tr>`
          )
          .join("")
        return `<div class="office"><h3>${escapeHtml(o.office)}</h3>
          <div class="counts">${ACTIONS.filter((a) => o.counts[a]).map((a) => `${ACTION_META[a].label}: <b>${o.counts[a]}</b>`).join(" &nbsp;·&nbsp; ")} &nbsp;·&nbsp; Documents: <b>${o.documentsHandled}</b></div>
          <table><thead><tr><th>#</th><th>Tracking No.</th><th>Requesting Office</th><th>Purpose</th><th>Actions</th><th>Now At</th><th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table></div>`
      })
      .join("")

    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>DTS Procurement Report – ${escapeHtml(periodLabel)}</title>
      <style>
        *{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:28px;font-size:11.5px}
        h1{font-size:18px;margin:0} h2{font-size:13px;margin:18px 0 8px} h3{font-size:13px;margin:0 0 4px}
        .muted{color:#555} .meta{margin-top:6px;line-height:1.6}
        table{width:100%;border-collapse:collapse} th,td{border:1px solid #ccc;padding:5px 7px;text-align:left;vertical-align:top}
        th{background:#f2f2f2;font-size:10px;text-transform:uppercase;letter-spacing:.03em}
        .num{text-align:right;white-space:nowrap} .mono{font-family:Consolas,monospace}
        .office{margin-top:16px;padding-top:10px;border-top:2px solid #333;page-break-inside:avoid}
        .counts{color:#333;margin-bottom:6px}
        .foot{margin-top:24px;font-size:10px;color:#666}
        @media print{body{margin:12mm}}
      </style></head><body>
      <h1>Bataan Document Tracking System</h1>
      <div class="muted">Procurement Report — actions taken per procurement office</div>
      <div class="meta"><b>Period:</b> ${escapeHtml(periodLabel)}${
        report.mode === "multiple" ? `<br/><b>Dates:</b> ${escapeHtml(report.days.map((d) => formatDay(d)).join(", "))}` : ""
      }<br/><b>Offices:</b> ${escapeHtml(report.selectedOffices.length ? report.selectedOffices.join(", ") : "All procurement offices")}<br/><b>Generated:</b> ${escapeHtml(
        new Date().toLocaleString()
      )}</div>
      <h2>Summary per Office</h2>
      <table><thead><tr><th>#</th><th>Office</th>${ACTIONS.map((a) => `<th class="num">${ACTION_META[a].label}</th>`).join("")}<th class="num">Documents</th><th class="num">Amount</th></tr></thead>
      <tbody>${summaryRows || `<tr><td colspan="${ACTIONS.length + 4}" style="text-align:center;color:#777">No actions in the selected period.</td></tr>`}</tbody>
      <tfoot><tr><th colspan="2" class="num">Total</th>${ACTIONS.map((a) => `<th class="num">${report.totals.counts[a]}</th>`).join("")}<th class="num">${report.totals.documentsHandled}</th><th class="num">${escapeHtml(
        formatPeso(report.totals.totalAmount)
      )}</th></tr></tfoot></table>
      ${sections ? `<h2>Documents per Office</h2>${sections}` : ""}
      <div class="foot">This is a system-generated report. A document handled by several offices is counted once in the total.</div>
      <script>window.onload=function(){window.print()}</script>
      </body></html>`)
    w.document.close()
  }

  const exportExcel = async () => {
    if (!report) return
    try {
      const XLSX = await import("xlsx")
      const wb = XLSX.utils.book_new()
      const summary: Array<Array<string | number>> = [
        ["Bataan Document Tracking System — Procurement Report"],
        [],
        ["Period", periodLabel],
        ...(report.mode === "multiple" ? [["Dates", report.days.map((d) => formatDay(d)).join(", ")]] : []),
        ["Offices", report.selectedOffices.length ? report.selectedOffices.join(", ") : "All procurement offices"],
        ["Generated", new Date(report.generatedAt).toLocaleString()],
        [],
        ["Office", ...ACTIONS.map((a) => ACTION_META[a].label), "Documents Handled", "Amount (PHP)"],
        ...visibleOffices.map((o) => [o.office, ...ACTIONS.map((a) => o.counts[a]), o.documentsHandled, o.totalAmount]),
        ["TOTAL", ...ACTIONS.map((a) => report.totals.counts[a]), report.totals.documentsHandled, report.totals.totalAmount],
      ]
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), "Summary")
      const details: Array<Array<string | number>> = [
        ["Office", "Action", "Date", "By", "Tracking No.", "PR No.", "OBR No.", "Requesting Office", "Purpose", "Now At", "Source of Fund", "Amount (PHP)"],
      ]
      for (const o of visibleOffices) {
        for (const d of o.documents) {
          for (const a of d.actions) {
            details.push([o.office, ACTION_META[a.type].label, formatDay(a.date), a.byUser, d.trackingNo, d.prNo, d.obrNo, d.requestingOffice, d.purpose, d.currentLocation, d.fund, d.amount])
          }
        }
      }
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(details), "Actions")
      const fileDate = report.days.length === 1 ? report.days[0] : `${report.days[0]}_to_${report.days[report.days.length - 1]}`
      XLSX.writeFile(wb, `DTS-Procurement-Report-${fileDate}.xlsx`)
      toast.success("The report has been exported successfully.")
    } catch {
      toast.error("Unable to export the report. Please try again.")
    }
  }

  /* --------------------------------------------------------- render */
  return (
    <div className="w-full space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          What each procurement office did on the selected date(s): documents received, transferred, approved, returned and completed.
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={printReport}
            disabled={!report || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-card px-3.5 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer className="size-4" />
            Print
          </button>
          <button
            type="button"
            onClick={() => void exportExcel()}
            disabled={!report || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-success px-3.5 text-sm font-medium text-white shadow-xs transition hover:bg-success/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="size-4" />
            Export Excel
          </button>
        </div>
      </header>

      {/* Filters */}
      <section className="rounded-xl border border-border/80 bg-card shadow-xs">
        <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <CalendarDays className="size-3.5" />
              Period
            </div>
            <DateSelector value={dates} onChange={setDates} pendingDate={pendingDate} onPendingDateChange={setPendingDate} onLimitReached={(m) => toast.info(m)} />
          </div>

          <div className="w-full space-y-2 lg:w-80 lg:shrink-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Building2 className="size-3.5" />
              Procurement offices
            </div>
            <OfficePicker
              options={officeOptions}
              loading={officesLoading}
              selected={selectedOffices}
              onToggle={toggleOffice}
              onChange={setSelectedOffices}
              search={officeSearch}
              onSearch={setOfficeSearch}
              filtered={filteredOfficeOptions}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-border bg-muted/30 px-5 py-2.5 text-xs text-muted-foreground">
          {selectionError ? (
            <span className="font-medium text-destructive">{selectionError}</span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              {loading ? <LoaderCircle className="size-3.5 animate-spin text-primary" /> : <CheckCircle2 className="size-3.5 text-success" />}
              {loading ? "Updating report…" : "The report updates automatically when you change the period or offices."}
            </span>
          )}
          <button
            type="button"
            onClick={() => void generate()}
            disabled={loading || Boolean(selectionError)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-medium text-foreground/80 transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </section>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <XCircle className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" onClick={() => void generate()} className="text-xs font-semibold underline underline-offset-2">
            Retry
          </button>
        </div>
      ) : null}

      {loading && !report ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-[104px] animate-pulse rounded-xl border border-border/80 bg-muted/50" />
          ))}
        </div>
      ) : null}

      {report ? (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">Procurement Summary</h2>
              <span className="inline-flex h-6 items-center gap-1 rounded-full bg-muted px-2.5 text-xs font-medium text-foreground/80">
                <CalendarDays className="size-3.5 text-muted-foreground" />
                {periodLabel}
              </span>
              <span className="inline-flex h-6 items-center gap-1 rounded-full bg-muted px-2.5 text-xs font-medium text-foreground/80" title={report.selectedOffices.join(", ")}>
                <Building2 className="size-3.5 text-muted-foreground" />
                {officesLabel}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              Updated {new Date(report.generatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            </span>
          </div>

          {/* Overall stats */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="col-span-2 flex flex-col justify-between rounded-xl border border-primary/20 bg-primary/[0.04] p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Documents handled</span>
                <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FileText className="size-4" />
                </span>
              </div>
              <div className="mt-2">
                <div className="text-3xl font-semibold leading-none tracking-tight tabular-nums text-foreground">{report.totals.documentsHandled}</div>
                <div className="mt-1.5 text-xs font-medium tabular-nums text-foreground/70">{formatPeso(report.totals.totalAmount)}</div>
              </div>
            </div>
            {ACTIONS.map((a) => (
              <ActionStat key={a} action={a} value={report.totals.counts[a]} />
            ))}
          </div>

          {/* Summary per office */}
          <section className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Summary per Procurement Office</h3>
                <p className="text-xs text-muted-foreground">
                  {visibleOffices.length} {visibleOffices.length === 1 ? "office" : "offices"} · number of actions taken · click a row to see its documents
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={hideIdleOffices} onChange={(e) => setHideIdleOffices(e.target.checked)} className="size-3.5 accent-primary" />
                Hide offices with no actions
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                <thead className="bg-muted/40">
                  <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <th className="h-10 px-5">Office</th>
                    {ACTIONS.map((a) => (
                      <th key={a} className="h-10 px-2 text-center">
                        {ACTION_META[a].label}
                      </th>
                    ))}
                    <th className="h-10 w-36 px-3">Mix</th>
                    <th className="h-10 px-3 text-right">Documents</th>
                    <th className="h-10 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleOffices.map((o, i) => (
                    <tr
                      key={o.office}
                      className="cursor-pointer transition-colors hover:bg-muted/40"
                      onClick={() => document.getElementById(`proc-office-${i}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-8 min-w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 px-2 text-[11px] font-bold text-primary">
                            {toOfficeAcronym(o.office) || "?"}
                          </span>
                          <span className="min-w-0 max-w-[260px] truncate text-xs text-foreground/80" title={o.office}>
                            {o.office}
                          </span>
                        </div>
                      </td>
                      {ACTIONS.map((a) => (
                        <td key={a} className="px-2 py-3 text-center">
                          {o.counts[a] ? (
                            <span className={`inline-flex h-6 min-w-8 items-center justify-center rounded-full px-2 text-xs font-semibold tabular-nums ring-1 ring-inset ${ACTION_META[a].badge}`}>
                              {o.counts[a]}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground/60">—</span>
                          )}
                        </td>
                      ))}
                      <td className="px-3 py-3">
                        <ActionBar counts={o.counts} total={o.totalActions} />
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-foreground">{o.documentsHandled}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums text-foreground/80">{formatPeso(o.totalAmount)}</td>
                    </tr>
                  ))}
                  {visibleOffices.length === 0 ? (
                    <tr>
                      <td colSpan={ACTIONS.length + 4} className="px-5 py-14">
                        <div className="flex flex-col items-center text-center">
                          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                            <PackageOpen className="size-6" />
                          </span>
                          <div className="mt-3 text-sm font-semibold text-foreground">No actions found</div>
                          <div className="mt-1 max-w-sm text-xs text-muted-foreground">
                            {officesLabel === "All procurement offices" ? "No procurement office" : "The selected office(s) did not"} act on any document in this period. Try a wider period, like “This month” or “Last month”.
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
                {visibleOffices.length ? (
                  <tfoot className="border-t border-border bg-muted/40">
                    <tr className="text-sm font-semibold text-foreground">
                      <td className="px-5 py-3 text-xs uppercase tracking-wide text-muted-foreground">Total</td>
                      {ACTIONS.map((a) => (
                        <td key={a} className="px-2 py-3 text-center tabular-nums">
                          {report.totals.counts[a]}
                        </td>
                      ))}
                      <td className="px-3 py-3">
                        <ActionBar counts={report.totals.counts} total={report.totals.totalActions} />
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums" title="A document handled by several offices is counted once">
                        {report.totals.documentsHandled}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatPeso(report.totals.totalAmount)}</td>
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
            {visibleOffices.length ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-5 py-2.5 text-[11px] text-muted-foreground">
                {ACTIONS.map((a) => (
                  <span key={a} className="inline-flex items-center gap-1.5">
                    <span className={`size-2 rounded-full ${ACTION_META[a].bar}`} />
                    {ACTION_META[a].label}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          {/* Documents per office */}
          {visibleOffices.some((o) => o.documents.length) ? (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground">Documents per Office</h3>
              {visibleOffices.map((o, i) => {
                const filter = officeFilter[o.office] ?? "all"
                const docs = filter === "all" ? o.documents : o.documents.filter((d) => d.actions.some((a) => a.type === filter))
                const filterOptions: Array<{ value: DetailFilter; label: string }> = [
                  { value: "all", label: `All ${o.documentsHandled}` },
                  ...ACTIONS.filter((a) => o.counts[a]).map((a) => ({ value: a as DetailFilter, label: `${ACTION_META[a].label} ${o.counts[a]}` })),
                ]
                return (
                  <section key={o.office} id={`proc-office-${i}`} className="scroll-mt-20 overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs">
                    <div className="flex flex-col gap-3 border-b border-border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="inline-flex h-9 min-w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 px-2 text-[11px] font-bold text-primary">
                          {toOfficeAcronym(o.office) || <Building2 className="size-4" />}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-foreground" title={o.office}>
                            {o.office}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {o.documentsHandled} {o.documentsHandled === 1 ? "document" : "documents"} · {o.totalActions} {o.totalActions === 1 ? "action" : "actions"} · {formatPeso(o.totalAmount)}
                          </div>
                        </div>
                      </div>
                      <Segmented<DetailFilter>
                        ariaLabel={`${o.office} actions`}
                        value={filter}
                        onChange={(v) => setOfficeFilter((prev) => ({ ...prev, [o.office]: v }))}
                        options={filterOptions}
                      />
                    </div>
                    {docs.length === 0 ? (
                      <div className="px-5 py-10 text-center text-xs text-muted-foreground">No documents for this office.</div>
                    ) : (
                      <div className="max-h-[440px] overflow-auto">
                        <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                          <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur">
                            <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                              <th className="h-9 px-5">Tracking No.</th>
                              <th className="h-9 px-3">Requesting Office</th>
                              <th className="h-9 px-3">Purpose</th>
                              <th className="h-9 px-3">Actions Taken</th>
                              <th className="h-9 px-3">Now At</th>
                              <th className="h-9 px-5 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {docs.map((d) => (
                              <tr key={d.id} className="align-top transition-colors hover:bg-muted/40">
                                <td className="whitespace-nowrap px-5 py-3">
                                  <div className="font-mono text-xs font-semibold text-foreground">{d.trackingNo}</div>
                                  {d.fund ? <div className="mt-0.5 text-[11px] text-muted-foreground">{d.fund}</div> : null}
                                </td>
                                <td className="whitespace-nowrap px-3 py-3">
                                  <span className="inline-flex h-6 items-center rounded-md bg-muted px-2 text-[11px] font-semibold text-foreground/80" title={d.requestingOffice}>
                                    {toOfficeAcronym(d.requestingOffice) || d.requestingOffice || "—"}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-xs text-foreground/80">
                                  <p className="line-clamp-2 max-w-[320px]" title={d.purpose}>
                                    {d.purpose || "—"}
                                  </p>
                                </td>
                                <td className="px-3 py-3">
                                  <div className="flex max-w-[280px] flex-wrap gap-1">
                                    {d.actions.map((a, idx) => (
                                      <span
                                        key={idx}
                                        className={`inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-semibold ring-1 ring-inset ${ACTION_META[a.type].badge}`}
                                        title={`${a.label}${a.byUser ? ` — ${a.byUser}` : ""}`}
                                      >
                                        {ACTION_META[a.type].label}
                                        <span className="font-medium opacity-75">{formatDay(a.date, { month: "short", day: "numeric" })}</span>
                                      </span>
                                    ))}
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-3 py-3">
                                  <span className="inline-flex h-6 items-center rounded-md bg-muted px-2 text-[11px] font-semibold text-foreground/80">{d.currentLocation || "—"}</span>
                                </td>
                                <td className="whitespace-nowrap px-5 py-3 text-right text-xs font-semibold tabular-nums text-foreground">{formatPeso(d.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
