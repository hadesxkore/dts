import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import {
  Ban,
  BarChart3,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  FileText,
  Inbox,
  LoaderCircle,
  Printer,
  RefreshCw,
  Search,
  Undo2,
  X,
  XCircle,
} from "lucide-react"
import API_URL from "../../lib/api"
import { toast } from "../../lib/toast"
import { toOfficeAcronym } from "../../utils/officeAcronym"
import { DateSelector, Segmented } from "../../components/reports/reportShared"
import {
  REPORT_INPUT,
  dateSelectionParams,
  escapeHtml,
  formatDay,
  formatPeso,
  periodLabelFor,
  toDayKey,
  validateDateSelection,
  type DateMode,
  type DateSelection,
} from "../../components/reports/reportUtils"

/* ------------------------------------------------------------------ types */

type Bucket = "ongoing" | "returned" | "completed" | "cancelled"

type OfficeOption = { name: string; description: string; type: string; archived: boolean }

type SummaryDocument = {
  id: string
  trackingNo: string
  prNo: string
  obrNo: string
  purpose: string
  fund: string
  amount: number
  status: string
  bucket: Bucket
  currentLocation: string
  createdBy: string
  dateFiled: string
  createdAt: string
  ageDays: number
}

type OfficeSummary = {
  office: string
  total: number
  totalAmount: number
  counts: Record<Bucket, number>
  documents: SummaryDocument[]
}

type SummaryResponse = {
  mode: DateMode
  days: string[]
  selectedOffices: string[]
  offices: OfficeSummary[]
  totals: { total: number; totalAmount: number; counts: Record<Bucket, number> }
  generatedAt: string
}

/* ---------------------------------------------------------------- consts */

const BUCKETS: Bucket[] = ["ongoing", "returned", "completed", "cancelled"]

const BUCKET_META: Record<Bucket, { label: string; badge: string; text: string; bar: string; icon: ReactNode; tone: string }> = {
  ongoing: { label: "Ongoing", badge: "bg-info/10 text-info ring-info/25", text: "text-info", bar: "bg-info", icon: <Clock className="size-4" />, tone: "bg-info/10 text-info" },
  returned: { label: "Returned", badge: "bg-warning/12 text-warning ring-warning/25", text: "text-warning", bar: "bg-warning", icon: <Undo2 className="size-4" />, tone: "bg-warning/12 text-warning" },
  completed: { label: "Completed", badge: "bg-success/10 text-success ring-success/25", text: "text-success", bar: "bg-success", icon: <CheckCircle2 className="size-4" />, tone: "bg-success/10 text-success" },
  cancelled: { label: "Cancelled", badge: "bg-destructive/10 text-destructive ring-destructive/25", text: "text-destructive", bar: "bg-destructive", icon: <Ban className="size-4" />, tone: "bg-destructive/10 text-destructive" },
}

/* -------------------------------------------------------- small pieces */

function StatCard({ bucket, value, percent }: { bucket: Bucket; value: number; percent: number }) {
  const meta = BUCKET_META[bucket]
  return (
    <div className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{meta.label}</span>
        <span className={`inline-flex size-8 items-center justify-center rounded-lg ${meta.tone}`}>{meta.icon}</span>
      </div>
      <div className="mt-2">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold leading-none tracking-tight tabular-nums text-foreground">{value}</span>
          <span className="text-xs font-medium tabular-nums text-muted-foreground">{percent}%</span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className={`h-full rounded-full transition-all ${meta.bar}`} style={{ width: `${percent}%` }} />
        </div>
      </div>
    </div>
  )
}

/** Stacked bar: share of each status in an office's documents. */
function DistributionBar({ counts, total }: { counts: Record<Bucket, number>; total: number }) {
  if (!total) return <div className="h-2 rounded-full bg-muted" />
  return (
    <div
      className="flex h-2 overflow-hidden rounded-full bg-muted"
      title={BUCKETS.map((b) => `${BUCKET_META[b].label}: ${counts[b]}`).join(" · ")}
    >
      {BUCKETS.map((b) =>
        counts[b] ? <div key={b} className={BUCKET_META[b].bar} style={{ width: `${(counts[b] / total) * 100}%` }} /> : null
      )}
    </div>
  )
}

/** Dropdown with search and checkboxes; no selection = all offices. */
function OfficePicker({
  options,
  filtered,
  loading,
  selected,
  onToggle,
  onChange,
  search,
  onSearch,
}: {
  options: OfficeOption[]
  filtered: OfficeOption[]
  loading: boolean
  selected: string[]
  onToggle: (name: string) => void
  onChange: (names: string[]) => void
  search: string
  onSearch: (v: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const label =
    selected.length === 0
      ? "All offices"
      : selected.length <= 2
        ? selected.map((n) => toOfficeAcronym(n) || n).join(", ")
        : `${selected.length} offices selected`

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-10 w-full items-center gap-2 rounded-lg border bg-card px-3 text-left text-sm shadow-xs transition ${
          open ? "border-primary ring-2 ring-primary/20" : "border-input hover:border-primary/40"
        }`}
      >
        <Building2 className="size-4 shrink-0 text-muted-foreground" />
        <span className={`min-w-0 flex-1 truncate ${selected.length ? "font-medium text-foreground" : "text-foreground/80"}`}>{label}</span>
        {selected.length ? (
          <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-semibold tabular-nums text-primary">{selected.length}</span>
        ) : null}
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {selected.length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {selected.slice(0, 6).map((n) => (
            <span key={n} className="inline-flex h-6 items-center gap-1 rounded-full bg-primary/10 pl-2 pr-0.5 text-[11px] font-medium text-primary" title={n}>
              {toOfficeAcronym(n) || n}
              <button type="button" onClick={() => onToggle(n)} className="inline-flex size-5 items-center justify-center rounded-full hover:bg-primary/15" aria-label={`Remove ${n}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
          {selected.length > 6 ? <span className="self-center text-[11px] text-muted-foreground">+{selected.length - 6} more</span> : null}
          <button type="button" onClick={() => onChange([])} className="ml-1 self-center text-[11px] font-medium text-muted-foreground hover:text-destructive">
            Clear
          </button>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-muted-foreground">All {options.length || ""} offices are included.</p>
      )}

      {open ? (
        <div className="absolute right-0 z-30 mt-2 w-full min-w-[300px] overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                autoFocus
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="Search offices…"
                className={`${REPORT_INPUT} w-full pl-8`}
                aria-label="Search offices"
              />
            </div>
          </div>
          <div className="flex items-center justify-between px-3 py-1.5 text-[11px]">
            <span className="text-muted-foreground">{selected.length ? `${selected.length} selected` : "None selected = all offices"}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChange(Array.from(new Set([...selected, ...filtered.map((o) => o.name)])))}
                className="font-semibold text-primary hover:underline"
              >
                Select {search.trim() ? "shown" : "all"}
              </button>
              <button type="button" onClick={() => onChange([])} className="font-medium text-muted-foreground hover:text-foreground hover:underline">
                Clear
              </button>
            </div>
          </div>
          <ul role="listbox" aria-multiselectable="true" className="max-h-72 overflow-y-auto border-t border-border py-1">
            {loading ? (
              <li className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" />
                Loading offices…
              </li>
            ) : filtered.length === 0 ? (
              <li className="py-6 text-center text-xs text-muted-foreground">No offices found.</li>
            ) : (
              filtered.map((o) => {
                const checked = selected.includes(o.name)
                return (
                  <li key={o.name} role="option" aria-selected={checked}>
                    <button
                      type="button"
                      onClick={() => onToggle(o.name)}
                      className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition ${checked ? "bg-primary/5" : "hover:bg-muted/50"}`}
                    >
                      <span
                        className={`inline-flex size-4 shrink-0 items-center justify-center rounded border ${
                          checked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card"
                        }`}
                      >
                        {checked ? <Check className="size-3" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">{o.name}</span>
                        {o.description ? <span className="block truncate text-[11px] text-muted-foreground">{o.description}</span> : null}
                      </span>
                      {o.archived ? <span className="rounded bg-muted px-1.5 text-[10px] text-muted-foreground">Archived</span> : null}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ page */

export default function ReportsPage({ title = "Reports" }: { title?: string }) {
  const today = useMemo(() => toDayKey(new Date()), [])
  const monthStart = useMemo(() => {
    const d = new Date()
    return toDayKey(new Date(d.getFullYear(), d.getMonth(), 1))
  }, [])

  const [dates, setDates] = useState<DateSelection>({
    mode: "range",
    singleDate: today,
    fromDate: monthStart,
    toDate: today,
    multiDates: [today],
  })
  const [pendingDate, setPendingDate] = useState(today)

  const [officeOptions, setOfficeOptions] = useState<OfficeOption[]>([])
  const [officesLoading, setOfficesLoading] = useState(false)
  const [officeSearch, setOfficeSearch] = useState("")
  const [selectedOffices, setSelectedOffices] = useState<string[]>([])

  const [report, setReport] = useState<SummaryResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [hideEmptyOffices, setHideEmptyOffices] = useState(true)
  const [officeTab, setOfficeTab] = useState<Record<string, Bucket>>({})

  const [outputDialog, setOutputDialog] = useState<null | "print" | "excel">(null)
  const [detailBuckets, setDetailBuckets] = useState<Bucket[]>(["ongoing"])

  const selectionError = validateDateSelection(dates)

  /* ------------------------------------------------------------ data */
  useEffect(() => {
    ;(async () => {
      try {
        setOfficesLoading(true)
        const token = localStorage.getItem("token")
        const res = await fetch(`${API_URL}/reports/admin/offices`, { headers: { Authorization: `Bearer ${token}` } })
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
      const res = await fetch(`${API_URL}/reports/admin/office-summary?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        let msg = ""
        try {
          msg = ((await res.json()) as { message?: string })?.message || ""
        } catch {
          msg = ""
        }
        throw new Error(msg || "Failed to generate the report.")
      }
      const data = (await res.json()) as SummaryResponse
      if (seq !== requestSeq.current) return
      setReport(data)
      setOfficeTab({})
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
    return hideEmptyOffices ? list.filter((o) => o.total > 0) : list
  }, [report, hideEmptyOffices])

  const periodLabel = report ? periodLabelFor(report.mode, report.days) : ""
  const officesLabel = report
    ? report.selectedOffices.length === 0
      ? "All offices"
      : report.selectedOffices.length === 1
        ? report.selectedOffices[0]
        : `${report.selectedOffices.length} offices`
    : ""

  const toggleOffice = (name: string) =>
    setSelectedOffices((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]))

  /* ---------------------------------------------------------- output */
  const outputOffices = (includeEmpty: boolean) => (report?.offices ?? []).filter((o) => includeEmpty || o.total > 0)

  const printReport = (buckets: Bucket[]) => {
    if (!report) return
    const w = window.open("", "_blank", "width=1100,height=800")
    if (!w) {
      toast.error("Please allow pop-ups to print the report.")
      return
    }
    const offices = outputOffices(!hideEmptyOffices)
    const summaryRows = offices
      .map(
        (o, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(o.office)}</td>${BUCKETS.map((b) => `<td class="num">${o.counts[b]}</td>`).join("")}<td class="num"><b>${o.total}</b></td><td class="num">${escapeHtml(formatPeso(o.totalAmount))}</td></tr>`
      )
      .join("")
    const sections = offices
      .map((o) => {
        const parts = buckets
          .map((b) => {
            const docs = o.documents.filter((d) => d.bucket === b)
            if (!docs.length) return ""
            const rows = docs
              .map(
                (d, i) => `<tr><td>${i + 1}</td><td class="mono">${escapeHtml(d.trackingNo)}</td><td>${escapeHtml(d.purpose)}</td><td>${escapeHtml(formatDay(d.dateFiled))}</td><td style="white-space:nowrap">${escapeHtml(d.currentLocation)}</td>${b === "ongoing" ? `<td class="num">${d.ageDays}</td>` : ""}<td class="num">${escapeHtml(formatPeso(d.amount))}</td></tr>`
              )
              .join("")
            return `<h4>${BUCKET_META[b].label} (${docs.length})</h4>
              <table><thead><tr><th>#</th><th>Tracking No.</th><th>Purpose</th><th>Date Filed</th><th>Location</th>${b === "ongoing" ? '<th class="num">Days</th>' : ""}<th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table>`
          })
          .join("")
        return `<div class="office"><h3>${escapeHtml(o.office)}</h3>
          <div class="counts">${BUCKETS.map((b) => `${BUCKET_META[b].label}: <b>${o.counts[b]}</b>`).join(" &nbsp;·&nbsp; ")} &nbsp;·&nbsp; Total: <b>${o.total}</b></div>
          ${parts || '<div class="none">No documents for the selected statuses.</div>'}</div>`
      })
      .join("")

    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>DTS Office Summary – ${escapeHtml(periodLabel)}</title>
      <style>
        *{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:28px;font-size:11.5px}
        h1{font-size:18px;margin:0} h2{font-size:13px;margin:18px 0 8px} h3{font-size:13px;margin:0 0 4px} h4{font-size:11.5px;margin:10px 0 4px}
        .muted{color:#555} .meta{margin-top:6px;line-height:1.6}
        table{width:100%;border-collapse:collapse} th,td{border:1px solid #ccc;padding:5px 7px;text-align:left;vertical-align:top}
        th{background:#f2f2f2;font-size:10px;text-transform:uppercase;letter-spacing:.03em}
        .num{text-align:right;white-space:nowrap} .mono{font-family:Consolas,monospace}
        .office{margin-top:16px;padding-top:10px;border-top:2px solid #333;page-break-inside:avoid}
        .counts{color:#333;margin-bottom:4px} .none{color:#777;font-style:italic}
        .foot{margin-top:24px;font-size:10px;color:#666}
        @media print{body{margin:12mm}}
      </style></head><body>
      <h1>Bataan Document Tracking System</h1>
      <div class="muted">Office Summary Report</div>
      <div class="meta"><b>Period:</b> ${escapeHtml(periodLabel)}${
        report.mode === "multiple" ? `<br/><b>Dates:</b> ${escapeHtml(report.days.map((d) => formatDay(d)).join(", "))}` : ""
      }<br/><b>Offices:</b> ${escapeHtml(report.selectedOffices.length ? report.selectedOffices.join(", ") : "All offices")}<br/><b>Details shown:</b> ${escapeHtml(
        buckets.map((b) => BUCKET_META[b].label).join(", ") || "Summary only"
      )}<br/><b>Generated:</b> ${escapeHtml(new Date().toLocaleString())}</div>
      <h2>Summary per Office</h2>
      <table><thead><tr><th>#</th><th>Office</th>${BUCKETS.map((b) => `<th class="num">${BUCKET_META[b].label}</th>`).join("")}<th class="num">Total</th><th class="num">Amount</th></tr></thead>
      <tbody>${summaryRows || '<tr><td colspan="8" style="text-align:center;color:#777">No documents for the selected period.</td></tr>'}</tbody>
      <tfoot><tr><th colspan="2" class="num">Total</th>${BUCKETS.map((b) => `<th class="num">${report.totals.counts[b]}</th>`).join("")}<th class="num">${report.totals.total}</th><th class="num">${escapeHtml(formatPeso(report.totals.totalAmount))}</th></tr></tfoot></table>
      ${buckets.length ? `<h2>Details per Office</h2>${sections}` : ""}
      <div class="foot">This is a system-generated report.</div>
      <script>window.onload=function(){window.print()}</script>
      </body></html>`)
    w.document.close()
  }

  const exportExcel = async (buckets: Bucket[]) => {
    if (!report) return
    try {
      const XLSX = await import("xlsx")
      const wb = XLSX.utils.book_new()
      const offices = outputOffices(!hideEmptyOffices)
      const summary: Array<Array<string | number>> = [
        ["Bataan Document Tracking System — Office Summary Report"],
        [],
        ["Period", periodLabel],
        ...(report.mode === "multiple" ? [["Dates", report.days.map((d) => formatDay(d)).join(", ")]] : []),
        ["Offices", report.selectedOffices.length ? report.selectedOffices.join(", ") : "All offices"],
        ["Generated", new Date(report.generatedAt).toLocaleString()],
        [],
        ["Office", ...BUCKETS.map((b) => BUCKET_META[b].label), "Total", "Amount (PHP)"],
        ...offices.map((o) => [o.office, ...BUCKETS.map((b) => o.counts[b]), o.total, o.totalAmount]),
        ["TOTAL", ...BUCKETS.map((b) => report.totals.counts[b]), report.totals.total, report.totals.totalAmount],
      ]
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), "Summary")
      if (buckets.length) {
        const details: Array<Array<string | number>> = [
          ["Office", "Status", "Tracking No.", "PR No.", "OBR No.", "Purpose", "Date Filed", "Current Location", "Days Since Filed", "Source of Fund", "Amount (PHP)"],
        ]
        for (const o of offices) {
          for (const d of o.documents.filter((x) => buckets.includes(x.bucket))) {
            details.push([o.office, BUCKET_META[d.bucket].label, d.trackingNo, d.prNo, d.obrNo, d.purpose, formatDay(d.dateFiled), d.currentLocation, d.ageDays, d.fund, d.amount])
          }
        }
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(details), "Details")
      }
      const fileDate = report.days.length === 1 ? report.days[0] : `${report.days[0]}_to_${report.days[report.days.length - 1]}`
      XLSX.writeFile(wb, `DTS-Office-Summary-${fileDate}.xlsx`)
      toast.success("The report has been exported successfully.")
    } catch {
      toast.error("Unable to export the report. Please try again.")
    }
  }

  /* --------------------------------------------------------- render */
  const total = report?.totals.total ?? 0
  const share = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0)

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <BarChart3 className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Documents filed per office on the selected date(s), by status, with the list of requests.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOutputDialog("print")}
            disabled={!report || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input bg-card px-3.5 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer className="size-4" />
            Print
          </button>
          <button
            type="button"
            onClick={() => setOutputDialog("excel")}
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
            <DateSelector
              value={dates}
              onChange={setDates}
              pendingDate={pendingDate}
              onPendingDateChange={setPendingDate}
              onLimitReached={(m) => toast.info(m)}
            />
          </div>

          <div className="w-full space-y-2 lg:w-80 lg:shrink-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Building2 className="size-3.5" />
              Offices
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
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-[104px] animate-pulse rounded-xl border border-border/80 bg-muted/50" />
          ))}
        </div>
      ) : null}

      {report ? (
        <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {/* What the numbers are for */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">Office Summary</h2>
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
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="col-span-2 flex flex-col justify-between rounded-xl border border-primary/20 bg-primary/[0.04] p-4 shadow-xs lg:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Total documents</span>
                <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FileText className="size-4" />
                </span>
              </div>
              <div className="mt-2">
                <div className="text-3xl font-semibold leading-none tracking-tight tabular-nums text-foreground">{report.totals.total}</div>
                <div className="mt-1.5 text-xs font-medium tabular-nums text-foreground/70">{formatPeso(report.totals.totalAmount)}</div>
              </div>
            </div>
            {BUCKETS.map((b) => (
              <StatCard key={b} bucket={b} value={report.totals.counts[b]} percent={share(report.totals.counts[b])} />
            ))}
          </div>

          {/* Summary per office */}
          <section className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Summary per Office</h3>
                <p className="text-xs text-muted-foreground">
                  {visibleOffices.length} {visibleOffices.length === 1 ? "office" : "offices"} · click a row to see its documents
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={hideEmptyOffices} onChange={(e) => setHideEmptyOffices(e.target.checked)} className="size-3.5 accent-primary" />
                Hide offices with no documents
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                <thead className="bg-muted/40">
                  <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <th className="h-10 px-5">Office</th>
                    {BUCKETS.map((b) => (
                      <th key={b} className="h-10 px-3 text-center">
                        {BUCKET_META[b].label}
                      </th>
                    ))}
                    <th className="h-10 w-40 px-3">Distribution</th>
                    <th className="h-10 px-3 text-right">Total</th>
                    <th className="h-10 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleOffices.map((o, i) => (
                    <tr
                      key={o.office}
                      className="cursor-pointer transition-colors hover:bg-muted/40"
                      onClick={() => document.getElementById(`office-section-${i}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-8 min-w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 px-2 text-[11px] font-bold text-primary">
                            {toOfficeAcronym(o.office) || "?"}
                          </span>
                          <span className="min-w-0 max-w-[280px] truncate text-xs text-foreground/80" title={o.office}>
                            {o.office}
                          </span>
                        </div>
                      </td>
                      {BUCKETS.map((b) => (
                        <td key={b} className="px-3 py-3 text-center">
                          {o.counts[b] ? (
                            <span className={`inline-flex h-6 min-w-8 items-center justify-center rounded-full px-2 text-xs font-semibold tabular-nums ring-1 ring-inset ${BUCKET_META[b].badge}`}>
                              {o.counts[b]}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground/60">—</span>
                          )}
                        </td>
                      ))}
                      <td className="px-3 py-3">
                        <DistributionBar counts={o.counts} total={o.total} />
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-foreground">{o.total}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums text-foreground/80">{formatPeso(o.totalAmount)}</td>
                    </tr>
                  ))}
                  {visibleOffices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-14">
                        <div className="flex flex-col items-center text-center">
                          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                            <Inbox className="size-6" />
                          </span>
                          <div className="mt-3 text-sm font-semibold text-foreground">No documents found</div>
                          <div className="mt-1 max-w-sm text-xs text-muted-foreground">
                            No requests were filed by {officesLabel === "All offices" ? "any office" : "the selected office(s)"} in this period. Try a wider period, like “This month” or “Last month”.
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
                      {BUCKETS.map((b) => (
                        <td key={b} className="px-3 py-3 text-center tabular-nums">
                          {report.totals.counts[b]}
                        </td>
                      ))}
                      <td className="px-3 py-3">
                        <DistributionBar counts={report.totals.counts} total={report.totals.total} />
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{report.totals.total}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{formatPeso(report.totals.totalAmount)}</td>
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
            {visibleOffices.length ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-5 py-2.5 text-[11px] text-muted-foreground">
                {BUCKETS.map((b) => (
                  <span key={b} className="inline-flex items-center gap-1.5">
                    <span className={`size-2 rounded-full ${BUCKET_META[b].bar}`} />
                    {BUCKET_META[b].label}
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          {/* Details per office */}
          {visibleOffices.length ? (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground">Details per Office</h3>
              {visibleOffices.map((o, i) => {
                const active = officeTab[o.office] ?? "ongoing"
                const docs = o.documents.filter((d) => d.bucket === active)
                return (
                  <section key={o.office} id={`office-section-${i}`} className="scroll-mt-20 overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs">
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
                            {o.total} {o.total === 1 ? "document" : "documents"} · {formatPeso(o.totalAmount)}
                          </div>
                        </div>
                      </div>
                      <Segmented<Bucket>
                        ariaLabel={`${o.office} status`}
                        value={active}
                        onChange={(b) => setOfficeTab((prev) => ({ ...prev, [o.office]: b }))}
                        options={BUCKETS.map((b) => ({
                          value: b,
                          label: `${BUCKET_META[b].label} ${o.counts[b]}`,
                        }))}
                      />
                    </div>
                    {docs.length === 0 ? (
                      <div className="px-5 py-10 text-center text-xs text-muted-foreground">
                        No {BUCKET_META[active].label.toLowerCase()} documents for this office.
                      </div>
                    ) : (
                      <div className="max-h-[440px] overflow-auto">
                        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                          <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur">
                            <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                              <th className="h-9 px-5">Tracking No.</th>
                              <th className="h-9 px-3">Purpose</th>
                              <th className="h-9 px-3">Date Filed</th>
                              <th className="h-9 px-3">Location</th>
                              {active === "ongoing" ? <th className="h-9 px-3 text-right">Days</th> : null}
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
                                <td className="px-3 py-3 text-xs text-foreground/80">
                                  <p className="line-clamp-2 max-w-[380px]" title={d.purpose}>
                                    {d.purpose || "—"}
                                  </p>
                                </td>
                                <td className="whitespace-nowrap px-3 py-3 text-xs text-muted-foreground">{formatDay(d.dateFiled)}</td>
                                <td className="whitespace-nowrap px-3 py-3">
                                  <span className="inline-flex h-6 items-center rounded-md bg-muted px-2 text-[11px] font-semibold text-foreground/80">
                                    {d.currentLocation || "—"}
                                  </span>
                                </td>
                                {active === "ongoing" ? (
                                  <td className="px-3 py-3 text-right">
                                    <span
                                      className={`inline-flex h-6 items-center rounded-full px-2 text-[11px] font-semibold tabular-nums ${
                                        d.ageDays > 14 ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"
                                      }`}
                                    >
                                      {d.ageDays}d
                                    </span>
                                  </td>
                                ) : null}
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

      {/* Print / Export options */}
      {outputDialog && report ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-report-output-title"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) setOutputDialog(null)
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOutputDialog(null)
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${outputDialog === "print" ? "bg-primary/10 text-primary" : "bg-success/10 text-success"}`}>
                  {outputDialog === "print" ? <Printer className="size-4" /> : <FileSpreadsheet className="size-4" />}
                </span>
                <div className="min-w-0">
                  <h2 id="admin-report-output-title" className="text-base font-semibold text-foreground">
                    {outputDialog === "print" ? "Print Office Summary" : "Export to Excel"}
                  </h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {officesLabel} · {periodLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOutputDialog(null)}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <p className="text-xs text-muted-foreground">
                The summary table per office is always included. Choose which document lists to show under each office:
              </p>
              <div className="space-y-1.5">
                {BUCKETS.map((b) => {
                  const checked = detailBuckets.includes(b)
                  return (
                    <label
                      key={b}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition ${checked ? "border-primary/40 bg-primary/5" : "border-border hover:bg-muted/40"}`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setDetailBuckets((prev) => (e.target.checked ? BUCKETS.filter((x) => x === b || prev.includes(x)) : prev.filter((x) => x !== b)))
                          }
                          className="size-4 accent-primary"
                        />
                        <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold ring-1 ring-inset ${BUCKET_META[b].badge}`}>
                          {BUCKET_META[b].label}
                        </span>
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {report.totals.counts[b]} {report.totals.counts[b] === 1 ? "document" : "documents"}
                      </span>
                    </label>
                  )
                })}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {hideEmptyOffices ? "Offices with no documents are left out" : "Offices with no documents are included"} (same as the on-screen setting).
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/40 px-5 py-3">
              <button
                type="button"
                onClick={() => setOutputDialog(null)}
                className="inline-flex h-9 items-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const kind = outputDialog
                  setOutputDialog(null)
                  if (kind === "print") printReport(detailBuckets)
                  else void exportExcel(detailBuckets)
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-sm font-medium shadow-xs transition ${
                  outputDialog === "print" ? "bg-primary text-primary-foreground hover:bg-primary/90" : "bg-success text-white hover:bg-success/90"
                }`}
              >
                {outputDialog === "print" ? <Printer className="size-4" /> : <FileSpreadsheet className="size-4" />}
                {outputDialog === "print" ? "Print" : "Export"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
