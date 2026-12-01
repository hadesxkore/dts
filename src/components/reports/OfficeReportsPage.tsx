import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import {
  CalendarDays,
  CalendarRange,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  Inbox,
  LoaderCircle,
  Printer,
  RefreshCw,
  Search,
  Send,
  Undo2,
  Wallet,
  X,
  XCircle,
} from "lucide-react"
import API_URL from "../../lib/api"
import { toast } from "../../lib/toast"

/* ------------------------------------------------------------------ types */

type DateMode = "single" | "range" | "multiple"
type Scope = "requests" | "processed"
type StatusBucket = "pre-validation" | "ongoing" | "returned" | "completed" | "discontinued"
type ActionType = "received" | "approved" | "returned" | "transferred" | "completed"

type ReportAction = { type: ActionType; label: string; byUser: string; at: string; date: string }

type ReportDocument = {
  id: string
  trackingNo: string
  prNo: string
  obrNo: string
  purpose: string
  fund: string
  amount: number
  status: string
  statusBucket: StatusBucket
  currentLocation: string
  requestingOffice: string
  createdBy: string
  createdAt: string
  date: string
  actions?: ReportAction[]
}

type ReportResponse = {
  office: string
  scope: Scope
  mode: DateMode
  days: string[]
  summary: {
    total: number
    totalAmount: number
    byStatus: Record<StatusBucket, number>
    byAction: Record<ActionType, number>
  }
  daily: Array<{ date: string; count: number; amount: number }>
  documents: ReportDocument[]
  generatedAt: string
}

/* ---------------------------------------------------------------- helpers */

const MAX_MULTIPLE_DATES = 31

const pad = (n: number) => String(n).padStart(2, "0")
const toDayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const fromDayKey = (key: string) => new Date(`${key}T00:00:00`)
const addDays = (d: Date, n: number) => {
  const c = new Date(d)
  c.setDate(c.getDate() + n)
  return c
}

const formatDay = (key: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) =>
  fromDayKey(key).toLocaleDateString(undefined, opts)

const NBSP = String.fromCharCode(160)
const formatPeso = (n: number) =>
  `₱${NBSP}${(Number.isFinite(n) ? n : 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const escapeHtml = (s: string) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string)

/** "BUDGET (ONGOING)" — current office with the status; just the status when they'd repeat. */
const statusWithOffice = (d: { statusBucket: StatusBucket; status: string; currentLocation: string }) => {
  const status = String(STATUS_META[d.statusBucket]?.label || d.status || "").toUpperCase()
  const office = String(d.currentLocation || "").trim().toUpperCase()
  if (!office || office === status) return status
  return `${office} (${status})`
}

const STATUS_META: Record<StatusBucket, { label: string; badge: string }> = {
  "pre-validation": { label: "Pre-validation", badge: "bg-warning/12 text-warning ring-warning/25" },
  ongoing: { label: "Ongoing", badge: "bg-info/10 text-info ring-info/25" },
  returned: { label: "Returned", badge: "bg-destructive/10 text-destructive ring-destructive/25" },
  completed: { label: "Completed", badge: "bg-success/10 text-success ring-success/25" },
  discontinued: { label: "Discontinued", badge: "bg-muted text-muted-foreground ring-border" },
}

const ALL_STATUSES: StatusBucket[] = ["pre-validation", "ongoing", "returned", "completed", "discontinued"]

const ACTION_META: Record<ActionType, { label: string; badge: string }> = {
  received: { label: "Received", badge: "bg-info/10 text-info" },
  approved: { label: "Approved", badge: "bg-success/10 text-success" },
  returned: { label: "Returned", badge: "bg-destructive/10 text-destructive" },
  transferred: { label: "Transferred", badge: "bg-primary/10 text-primary" },
  completed: { label: "Completed", badge: "bg-success/10 text-success" },
}

const INPUT =
  "h-9 rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"

/* ------------------------------------------------------- small components */

function StatCard({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string
  value: string | number
  hint?: string
  icon: ReactNode
  tone: "primary" | "success" | "warning" | "info" | "destructive" | "muted"
}) {
  const toneClass = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/10 text-success",
    warning: "bg-warning/12 text-warning",
    info: "bg-info/10 text-info",
    destructive: "bg-destructive/10 text-destructive",
    muted: "bg-muted text-muted-foreground",
  }[tone]
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border/80 bg-card p-4 shadow-xs">
      <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-lg ${toneClass}`}>{icon}</span>
      <div className="min-w-0">
        <div className="truncate text-xl font-semibold leading-tight tabular-nums text-foreground">{value}</div>
        <div className="mt-0.5 truncate text-xs text-muted-foreground">{label}</div>
        {hint ? <div className="mt-0.5 truncate text-[11px] text-muted-foreground/80">{hint}</div> : null}
      </div>
    </div>
  )
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T
  onChange: (v: T) => void
  options: Array<{ value: T; label: string; icon?: ReactNode }>
  ariaLabel: string
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex flex-wrap rounded-lg border border-input bg-muted/50 p-0.5">
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.value)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition ${
              selected ? "bg-card text-primary shadow-xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {o.icon}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ page */

export default function OfficeReportsPage({
  variant,
  officeLabel,
}: {
  variant: "end-user" | "procurement"
  officeLabel?: string
}) {
  const today = useMemo(() => toDayKey(new Date()), [])
  const monthStart = useMemo(() => {
    const d = new Date()
    return toDayKey(new Date(d.getFullYear(), d.getMonth(), 1))
  }, [])

  const [mode, setMode] = useState<DateMode>("range")
  const [singleDate, setSingleDate] = useState(today)
  const [fromDate, setFromDate] = useState(monthStart)
  const [toDate, setToDate] = useState(today)
  const [multiDates, setMultiDates] = useState<string[]>([today])
  const [pendingDate, setPendingDate] = useState(today)
  const [scope, setScope] = useState<Scope>("requests")

  const [report, setReport] = useState<ReportResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | StatusBucket>("all")
  const [showEmptyDays, setShowEmptyDays] = useState(false)
  const [outputDialog, setOutputDialog] = useState<null | "print" | "excel">(null)
  const [outputStatuses, setOutputStatuses] = useState<StatusBucket[]>(ALL_STATUSES)

  /* ---------------- validation of the current date selection ---------------- */
  const selectionError = useMemo(() => {
    if (mode === "single") return singleDate ? null : "Please select a date."
    if (mode === "range") {
      if (!fromDate || !toDate) return "Please select a start and end date."
      if (fromDate > toDate) return "The start date must be on or before the end date."
      const span = Math.round((fromDayKey(toDate).getTime() - fromDayKey(fromDate).getTime()) / 86400000) + 1
      if (span > 366) return "The date range cannot exceed 366 days."
      return null
    }
    if (multiDates.length === 0) return "Please add at least one date."
    return null
  }, [mode, singleDate, fromDate, toDate, multiDates])

  const buildParams = useCallback(() => {
    const p = new URLSearchParams()
    p.set("mode", mode)
    p.set("tz", String(new Date().getTimezoneOffset()))
    p.set("scope", variant === "procurement" ? scope : "requests")
    if (mode === "single") p.set("date", singleDate)
    else if (mode === "range") {
      p.set("from", fromDate)
      p.set("to", toDate)
    } else p.set("dates", [...multiDates].sort().join(","))
    return p
  }, [mode, scope, variant, singleDate, fromDate, toDate, multiDates])

  const generate = useCallback(async () => {
    if (selectionError) {
      toast.error(selectionError)
      return
    }
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const res = await fetch(`${API_URL}/reports/office-activity?${buildParams().toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        let msg = ""
        try {
          msg = ((await res.json()) as { message?: string })?.message || ""
        } catch {
          msg = ""
        }
        throw new Error(msg || "Failed to generate report.")
      }
      const data = (await res.json()) as ReportResponse
      setReport(data)
      setStatusFilter("all")
      setSearch("")
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to generate report."
      setError(msg)
    } finally {
      setLoading(false)
    }
  }, [buildParams, selectionError])

  // Initial load (this month).
  useEffect(() => {
    void generate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Re-run automatically when the procurement scope changes.
  useEffect(() => {
    if (report && variant === "procurement" && report.scope !== scope) void generate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope])

  /* -------------------------------------------------------------- presets */
  const applyPreset = (key: "today" | "yesterday" | "last7" | "thisMonth" | "lastMonth") => {
    const now = new Date()
    if (key === "today" || key === "yesterday") {
      setMode("single")
      setSingleDate(key === "today" ? today : toDayKey(addDays(now, -1)))
      return
    }
    setMode("range")
    if (key === "last7") {
      setFromDate(toDayKey(addDays(now, -6)))
      setToDate(today)
    } else if (key === "thisMonth") {
      setFromDate(monthStart)
      setToDate(today)
    } else {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const last = new Date(now.getFullYear(), now.getMonth(), 0)
      setFromDate(toDayKey(first))
      setToDate(toDayKey(last))
    }
  }

  const addMultiDate = () => {
    if (!pendingDate) return
    if (multiDates.includes(pendingDate)) {
      toast.info("That date is already selected.")
      return
    }
    if (multiDates.length >= MAX_MULTIPLE_DATES) {
      toast.error(`You can select up to ${MAX_MULTIPLE_DATES} dates.`)
      return
    }
    setMultiDates((prev) => [...prev, pendingDate].sort())
  }

  /* ------------------------------------------------------------ derived */
  const isProcessed = report?.scope === "processed"

  // Search applies to the table and to Print / Export; status is chosen separately for each.
  const searchedDocs = useMemo(() => {
    const docs = report?.documents ?? []
    const q = search.trim().toLowerCase()
    if (!q) return docs
    return docs.filter((d) =>
      [d.trackingNo, d.purpose, d.fund, d.prNo, d.obrNo, d.createdBy, d.requestingOffice, d.currentLocation]
        .some((v) => String(v || "").toLowerCase().includes(q))
    )
  }, [report, search])

  const filteredDocs = useMemo(
    () => (statusFilter === "all" ? searchedDocs : searchedDocs.filter((d) => d.statusBucket === statusFilter)),
    [searchedDocs, statusFilter]
  )

  const outputCounts = useMemo(() => {
    const c = Object.fromEntries(ALL_STATUSES.map((k) => [k, 0])) as Record<StatusBucket, number>
    for (const d of searchedDocs) c[d.statusBucket] = (c[d.statusBucket] || 0) + 1
    return c
  }, [searchedDocs])

  const outputDocs = useMemo(
    () => searchedDocs.filter((d) => outputStatuses.includes(d.statusBucket)),
    [searchedDocs, outputStatuses]
  )

  const openOutputDialog = (kind: "print" | "excel") => {
    setOutputStatuses(statusFilter === "all" ? ALL_STATUSES : [statusFilter])
    setOutputDialog(kind)
  }

  const statusesLabel = (statuses: StatusBucket[]) =>
    statuses.length === ALL_STATUSES.length ? "All statuses" : statuses.map((k) => STATUS_META[k].label).join(", ")

  const filteredAmount = useMemo(() => filteredDocs.reduce((sum, d) => sum + (d.amount || 0), 0), [filteredDocs])

  const visibleDaily = useMemo(() => {
    const rows = report?.daily ?? []
    return showEmptyDays ? rows : rows.filter((r) => r.count > 0)
  }, [report, showEmptyDays])

  const periodLabel = useMemo(() => {
    if (!report) return ""
    const d = report.days
    if (report.mode === "single" || d.length === 1) return formatDay(d[0], { month: "long", day: "numeric", year: "numeric" })
    if (report.mode === "range") return `${formatDay(d[0])} – ${formatDay(d[d.length - 1])}`
    return `${d.length} selected dates`
  }, [report])

  const scopeLabel = isProcessed ? "Documents Processed by My Office" : "My Office's Requests"

  /* -------------------------------------------------------------- export */
  const exportExcel = async (docs: ReportDocument[], statuses: StatusBucket[]) => {
    if (!report) return
    const docsAmount = docs.reduce((sum, d) => sum + (d.amount || 0), 0)
    try {
      const XLSX = await import("xlsx")
      const wb = XLSX.utils.book_new()

      const summaryRows: Array<Array<string | number>> = [
        ["Bataan Document Tracking System — Office Report"],
        [],
        ["Office", report.office],
        ["Report", scopeLabel],
        ["Period", periodLabel],
        ...(report.mode === "multiple" ? [["Dates", report.days.map((d) => formatDay(d)).join(", ")]] : []),
        ["Included statuses", statusesLabel(statuses)],
        ...(search.trim() ? [["Search filter", search.trim()]] : []),
        ["Generated", new Date(report.generatedAt).toLocaleString()],
        [],
        ["Total documents", docs.length],
        ["Total amount (PHP)", Math.round(docsAmount * 100) / 100],
        [],
        ["Status", "Count"],
        ...statuses.map((k) => [STATUS_META[k].label, docs.filter((d) => d.statusBucket === k).length]),
        ...(isProcessed
          ? [[], ["Action", "Count"], ...(Object.keys(ACTION_META) as ActionType[]).map((k) => [ACTION_META[k].label, report.summary.byAction[k] || 0])]
          : []),
      ]
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), "Summary")

      const dailyRows = [
        ["Date", isProcessed ? "Actions" : "Documents", "Amount (PHP)"],
        ...report.daily.map((r) => [formatDay(r.date), r.count, r.amount]),
      ]
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dailyRows), "Daily Breakdown")

      const docRows = [
        [
          "Date",
          "Tracking No.",
          "PR No.",
          "OBR No.",
          "Purpose",
          ...(isProcessed ? ["Requesting Office", "Actions"] : ["Created By"]),
          "Source of Fund",
          "Amount (PHP)",
          "Status",
        ],
        ...docs.map((d) => [
          formatDay(d.date),
          d.trackingNo,
          d.prNo,
          d.obrNo,
          d.purpose,
          ...(isProcessed
            ? [d.requestingOffice, (d.actions || []).map((a) => `${ACTION_META[a.type].label} (${formatDay(a.date)})`).join("; ")]
            : [d.createdBy]),
          d.fund,
          d.amount,
          statusWithOffice(d),
        ]),
      ]
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(docRows), "Documents")

      const fileDate = report.days.length === 1 ? report.days[0] : `${report.days[0]}_to_${report.days[report.days.length - 1]}`
      const statusPart = statuses.length === ALL_STATUSES.length ? "" : `-${statuses.join("_")}`
      XLSX.writeFile(wb, `DTS-Report-${isProcessed ? "Processed" : "Requests"}${statusPart}-${fileDate}.xlsx`)
      toast.success("The report has been exported successfully.")
    } catch {
      toast.error("Unable to export the report. Please try again.")
    }
  }

  const printReport = (docs: ReportDocument[], statuses: StatusBucket[]) => {
    if (!report) return
    const docsAmount = docs.reduce((sum, d) => sum + (d.amount || 0), 0)
    const w = window.open("", "_blank", "width=1100,height=800")
    if (!w) {
      toast.error("Please allow pop-ups to print the report.")
      return
    }
    const statusCells = statuses
      .map((k) => `<td><div class="k">${STATUS_META[k].label}</div><div class="v">${docs.filter((d) => d.statusBucket === k).length}</div></td>`)
      .join("")
    const rows = docs
      .map(
        (d, i) => `<tr>
          <td>${i + 1}</td>
          <td>${escapeHtml(formatDay(d.date))}</td>
          <td class="mono">${escapeHtml(d.trackingNo)}</td>
          <td>${escapeHtml(d.purpose)}</td>
          <td>${escapeHtml(isProcessed ? d.requestingOffice : d.createdBy)}</td>
          <td>${escapeHtml(d.fund)}</td>
          <td class="num">${escapeHtml(formatPeso(d.amount))}</td>
          <td style="white-space:nowrap">${escapeHtml(statusWithOffice(d))}</td>
        </tr>`
      )
      .join("")
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>DTS Report – ${escapeHtml(periodLabel)}</title>
      <style>
        *{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:28px;font-size:12px}
        h1{font-size:18px;margin:0} h2{font-size:13px;margin:18px 0 8px}
        .muted{color:#555} .meta{margin-top:6px;line-height:1.6}
        table{width:100%;border-collapse:collapse} th,td{border:1px solid #ccc;padding:6px 8px;text-align:left;vertical-align:top}
        th{background:#f2f2f2;font-size:11px;text-transform:uppercase;letter-spacing:.03em}
        .num{text-align:right;white-space:nowrap} .mono{font-family:Consolas,monospace}
        .stats td{border:1px solid #ddd;text-align:center} .stats .k{font-size:10px;color:#555;text-transform:uppercase} .stats .v{font-size:16px;font-weight:bold;margin-top:2px}
        .foot{margin-top:24px;font-size:10px;color:#666}
        @media print{body{margin:12mm}}
      </style></head><body>
      <h1>Bataan Document Tracking System</h1>
      <div class="muted">Office Report — ${escapeHtml(scopeLabel)}</div>
      <div class="meta"><b>Office:</b> ${escapeHtml(report.office)}<br/><b>Period:</b> ${escapeHtml(periodLabel)}${
        report.mode === "multiple" ? `<br/><b>Dates:</b> ${escapeHtml(report.days.map((d) => formatDay(d)).join(", "))}` : ""
      }<br/><b>Included statuses:</b> ${escapeHtml(statusesLabel(statuses))}${search.trim() ? `<br/><b>Search filter:</b> ${escapeHtml(search.trim())}` : ""}<br/><b>Generated:</b> ${escapeHtml(new Date().toLocaleString())}</div>
      <h2>Summary</h2>
      <table class="stats"><tr>
        <td><div class="k">Total Documents</div><div class="v">${docs.length}</div></td>
        <td><div class="k">Total Amount</div><div class="v">${escapeHtml(formatPeso(docsAmount))}</div></td>
        ${statusCells}
      </tr></table>
      <h2>Documents (${docs.length})</h2>
      <table><thead><tr><th>#</th><th>Date</th><th>Tracking No.</th><th>Purpose</th><th>${isProcessed ? "Requesting Office" : "Created By"}</th><th>Fund</th><th class="num">Amount</th><th>Status</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8" style="text-align:center;color:#777">No documents match the selected statuses.</td></tr>'}</tbody>
      <tfoot><tr><th colspan="6" class="num">Total</th><th class="num">${escapeHtml(formatPeso(docsAmount))}</th><th></th></tr></tfoot></table>
      <div class="foot">This is a system-generated report.</div>
      <script>window.onload=function(){window.print()}</script>
      </body></html>`)
    w.document.close()
  }

  /* --------------------------------------------------------------- render */
  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {variant === "procurement"
              ? "Summaries of your office's requests and the documents your office has processed."
              : "Summary of your office's requests for any day, date range, or set of dates."}
            {officeLabel ? <span className="ml-1 font-medium text-foreground/80">· {officeLabel}</span> : null}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openOutputDialog("print")}
            disabled={!report || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-input bg-card px-3.5 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer className="size-4" />
            Print
          </button>
          <button
            type="button"
            onClick={() => openOutputDialog("excel")}
            disabled={!report || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-success/30 bg-success/10 px-3.5 text-sm font-medium text-success shadow-xs transition hover:bg-success/15 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="size-4" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-border/80 bg-card shadow-xs">
        <div className="flex flex-col gap-4 p-4">
          {variant === "procurement" ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-foreground/80">Report type</span>
              <Segmented<Scope>
                ariaLabel="Report type"
                value={scope}
                onChange={setScope}
                options={[
                  { value: "requests", label: "My Office's Requests", icon: <FileText className="size-3.5" /> },
                  { value: "processed", label: "Processed by My Office", icon: <CheckCircle2 className="size-3.5" /> },
                ]}
              />
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-foreground/80">Date selection</span>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented<DateMode>
                ariaLabel="Date selection mode"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "single", label: "Single date", icon: <CalendarDays className="size-3.5" /> },
                  { value: "range", label: "Date range", icon: <CalendarRange className="size-3.5" /> },
                  { value: "multiple", label: "Multiple dates", icon: <CalendarPlus className="size-3.5" /> },
                ]}
              />
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ["today", "Today"],
                    ["yesterday", "Yesterday"],
                    ["last7", "Last 7 days"],
                    ["thisMonth", "This month"],
                    ["lastMonth", "Last month"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyPreset(key)}
                    className="inline-flex h-7 items-center rounded-full border border-border px-2.5 text-[11px] font-medium text-muted-foreground transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-1 flex-wrap items-end gap-3">
              {mode === "single" ? (
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-foreground/80">Date</span>
                  <input
                    type="date"
                    value={singleDate}
                    max={today}
                    onChange={(e) => setSingleDate(e.target.value)}
                    className={INPUT}
                  />
                </label>
              ) : mode === "range" ? (
                <>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-foreground/80">From</span>
                    <input
                      type="date"
                      value={fromDate}
                      max={toDate || today}
                      onChange={(e) => setFromDate(e.target.value)}
                      className={INPUT}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-foreground/80">To</span>
                    <input
                      type="date"
                      value={toDate}
                      min={fromDate}
                      max={today}
                      onChange={(e) => setToDate(e.target.value)}
                      className={INPUT}
                    />
                  </label>
                </>
              ) : (
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-xs font-medium text-foreground/80">
                    Selected dates <span className="font-normal text-muted-foreground">({multiDates.length}/{MAX_MULTIPLE_DATES})</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={pendingDate}
                      max={today}
                      onChange={(e) => setPendingDate(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          addMultiDate()
                        }
                      }}
                      className={INPUT}
                      aria-label="Date to add"
                    />
                    <button
                      type="button"
                      onClick={addMultiDate}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60"
                    >
                      <CalendarPlus className="size-4" />
                      Add date
                    </button>
                    {multiDates.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setMultiDates([])}
                        className="text-xs font-medium text-muted-foreground hover:text-destructive"
                      >
                        Clear all
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {multiDates.length === 0 ? (
                      <span className="text-xs text-muted-foreground">No dates selected yet. Pick a date and click “Add date”.</span>
                    ) : (
                      multiDates.map((d) => (
                        <span
                          key={d}
                          className="inline-flex h-7 items-center gap-1 rounded-full bg-primary/10 pl-2.5 pr-1 text-xs font-medium text-primary"
                        >
                          {formatDay(d, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                          <button
                            type="button"
                            onClick={() => setMultiDates((prev) => prev.filter((x) => x !== d))}
                            className="inline-flex size-5 items-center justify-center rounded-full hover:bg-primary/15"
                            aria-label={`Remove ${formatDay(d)}`}
                          >
                            <X className="size-3" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col items-start gap-1 lg:items-end">
              <button
                type="button"
                onClick={() => void generate()}
                disabled={loading || Boolean(selectionError)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                Generate Report
              </button>
              {selectionError ? <span className="text-[11px] text-destructive">{selectionError}</span> : null}
            </div>
          </div>
        </div>
      </div>

      {error ? (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <XCircle className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" onClick={() => void generate()} className="text-xs font-semibold underline underline-offset-2">
            Retry
          </button>
        </div>
      ) : null}

      {loading && !report ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[76px] animate-pulse rounded-lg border border-border/80 bg-muted/50" />
          ))}
        </div>
      ) : null}

      {report ? (
        <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {/* Report heading */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{scopeLabel}</span> · {report.office} ·{" "}
              <span className="font-medium text-foreground/80">{periodLabel}</span>
            </div>
            <div className="text-[11px] text-muted-foreground">
              Generated {new Date(report.generatedAt).toLocaleString()}
            </div>
          </div>

          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total documents" value={report.summary.total} icon={<FileText className="size-5" />} tone="primary" />
            <StatCard label="Total amount" value={formatPeso(report.summary.totalAmount)} icon={<Wallet className="size-5" />} tone="info" />
            {isProcessed ? (
              <>
                <StatCard label="Approved" value={report.summary.byAction.approved || 0} hint={`${report.summary.byAction.received || 0} received`} icon={<CheckCircle2 className="size-5" />} tone="success" />
                <StatCard label="Returned" value={report.summary.byAction.returned || 0} hint={`${report.summary.byAction.transferred || 0} transferred`} icon={<Undo2 className="size-5" />} tone="destructive" />
              </>
            ) : (
              <>
                <StatCard label="Completed" value={report.summary.byStatus.completed || 0} icon={<CheckCircle2 className="size-5" />} tone="success" />
                <StatCard
                  label="Ongoing"
                  value={(report.summary.byStatus.ongoing || 0) + (report.summary.byStatus["pre-validation"] || 0)}
                  hint={`${report.summary.byStatus["pre-validation"] || 0} in pre-validation`}
                  icon={<Clock className="size-5" />}
                  tone="warning"
                />
              </>
            )}
          </div>

          {/* Status breakdown chips */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 ring-inset transition ${
                statusFilter === "all" ? "bg-foreground text-background ring-foreground" : "bg-card text-foreground ring-border hover:bg-muted"
              }`}
            >
              All <span className="tabular-nums opacity-70">{report.summary.total}</span>
            </button>
            {(Object.keys(STATUS_META) as StatusBucket[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(statusFilter === k ? "all" : k)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 ring-inset transition ${
                  statusFilter === k ? STATUS_META[k].badge : "bg-card text-muted-foreground ring-border hover:bg-muted"
                }`}
              >
                {STATUS_META[k].label}
                <span className="tabular-nums opacity-70">{report.summary.byStatus[k] || 0}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
            {/* Documents table */}
            <div className="min-w-0 overflow-hidden rounded-lg border border-border/80 bg-card shadow-xs">
              <div className="flex flex-col gap-2 border-b border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm font-semibold text-foreground">
                  Documents <span className="font-normal text-muted-foreground">({filteredDocs.length})</span>
                </div>
                <div className="relative w-full sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search tracking no., purpose, fund..."
                    className={`${INPUT} w-full pl-9`}
                    aria-label="Search documents"
                  />
                </div>
              </div>
              <div className="max-h-[560px] overflow-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead className="sticky top-0 z-10 border-b border-border bg-muted/80 backdrop-blur">
                    <tr className="text-xs text-muted-foreground">
                      <th className="h-10 px-3 font-medium">Date</th>
                      <th className="h-10 px-3 font-medium">Tracking No.</th>
                      <th className="h-10 px-3 font-medium">Purpose</th>
                      <th className="h-10 px-3 font-medium">{isProcessed ? "Actions" : "Created By"}</th>
                      <th className="h-10 px-3 text-right font-medium">Amount</th>
                      <th className="h-10 px-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredDocs.map((d) => (
                      <tr key={d.id} className="align-top transition-colors hover:bg-muted/40">
                        <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted-foreground">{formatDay(d.date)}</td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="font-mono text-xs font-semibold text-foreground">{d.trackingNo}</div>
                          {isProcessed && d.requestingOffice ? (
                            <div className="max-w-[180px] truncate text-[11px] text-muted-foreground" title={d.requestingOffice}>
                              {d.requestingOffice}
                            </div>
                          ) : d.fund ? (
                            <div className="text-[11px] text-muted-foreground">{d.fund}</div>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-foreground/80">
                          <p className="line-clamp-2 max-w-[340px]" title={d.purpose}>
                            {d.purpose || "—"}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          {isProcessed ? (
                            <div className="flex max-w-[220px] flex-wrap gap-1">
                              {(d.actions || []).map((a, i) => (
                                <span
                                  key={i}
                                  title={`${a.label}${a.byUser ? ` — ${a.byUser}` : ""} (${new Date(a.at).toLocaleString()})`}
                                  className={`inline-flex h-5 items-center rounded px-1.5 text-[10px] font-semibold ${ACTION_META[a.type].badge}`}
                                >
                                  {ACTION_META[a.type].label}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-foreground/80">{d.createdBy || "—"}</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right text-xs font-medium tabular-nums text-foreground">
                          {formatPeso(d.amount)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <span
                            className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold ring-1 ring-inset ${STATUS_META[d.statusBucket]?.badge || STATUS_META.ongoing.badge}`}
                          >
                            {STATUS_META[d.statusBucket]?.label || d.status}
                          </span>
                          <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">{d.currentLocation}</div>
                        </td>
                      </tr>
                    ))}
                    {filteredDocs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-14">
                          <div className="flex flex-col items-center text-center">
                            <span className="inline-flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                              <Inbox className="size-5" />
                            </span>
                            <div className="mt-3 text-sm font-medium text-foreground">No documents found</div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {report.documents.length === 0
                                ? "There is no activity for the selected date(s)."
                                : "Try a different search or status filter."}
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                  {filteredDocs.length > 0 ? (
                    <tfoot className="sticky bottom-0 border-t border-border bg-muted/80 backdrop-blur">
                      <tr className="text-xs">
                        <td colSpan={4} className="px-3 py-2.5 text-right font-semibold text-foreground/80">
                          Total ({filteredDocs.length})
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-foreground">
                          {formatPeso(filteredAmount)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  ) : null}
                </table>
              </div>
            </div>

            {/* Daily breakdown */}
            <div className="h-fit overflow-hidden rounded-lg border border-border/80 bg-card shadow-xs">
              <div className="flex items-center justify-between gap-2 border-b border-border p-3">
                <div className="text-sm font-semibold text-foreground">Daily Breakdown</div>
                {report.days.length > 1 ? (
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={showEmptyDays}
                      onChange={(e) => setShowEmptyDays(e.target.checked)}
                      className="size-3.5 accent-primary"
                    />
                    Show empty days
                  </label>
                ) : null}
              </div>
              <div className="max-h-[520px] overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 border-b border-border bg-muted/80 backdrop-blur">
                    <tr className="text-muted-foreground">
                      <th className="h-9 px-3 font-medium">Date</th>
                      <th className="h-9 px-3 text-right font-medium">{isProcessed ? "Actions" : "Docs"}</th>
                      <th className="h-9 px-3 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {visibleDaily.map((r) => (
                      <tr key={r.date} className={r.count === 0 ? "text-muted-foreground" : ""}>
                        <td className="whitespace-nowrap px-3 py-2">{formatDay(r.date, { weekday: "short", month: "short", day: "numeric" })}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{r.count}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatPeso(r.amount)}</td>
                      </tr>
                    ))}
                    {visibleDaily.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-3 py-8 text-center text-muted-foreground">
                          No activity on the selected date(s).
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              {isProcessed ? (
                <div className="flex items-start gap-1.5 border-t border-border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
                  <Send className="size-3 shrink-0 translate-y-0.5" />
                  Counts every action your office logged (received, approved, returned, transferred, completed).
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Print / Export options */}
      {outputDialog && report ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-output-title"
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
                <span
                  className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${
                    outputDialog === "print" ? "bg-primary/10 text-primary" : "bg-success/10 text-success"
                  }`}
                >
                  {outputDialog === "print" ? <Printer className="size-4" /> : <FileSpreadsheet className="size-4" />}
                </span>
                <div className="min-w-0">
                  <h2 id="report-output-title" className="text-base font-semibold text-foreground">
                    {outputDialog === "print" ? "Print Report" : "Export to Excel"}
                  </h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {scopeLabel} · {periodLabel}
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
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground/80">Statuses to include</span>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setOutputStatuses(ALL_STATUSES)}
                    className="font-medium text-primary hover:underline"
                  >
                    Select all
                  </button>
                  <span className="text-border">|</span>
                  <button
                    type="button"
                    onClick={() => setOutputStatuses([])}
                    className="font-medium text-muted-foreground hover:text-foreground hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {ALL_STATUSES.map((k) => {
                  const checked = outputStatuses.includes(k)
                  return (
                    <label
                      key={k}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition ${
                        checked ? "border-primary/40 bg-primary/5" : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setOutputStatuses((prev) =>
                              e.target.checked
                                ? ALL_STATUSES.filter((x) => x === k || prev.includes(x))
                                : prev.filter((x) => x !== k)
                            )
                          }
                          className="size-4 accent-primary"
                        />
                        <span
                          className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold ring-1 ring-inset ${STATUS_META[k].badge}`}
                        >
                          {STATUS_META[k].label}
                        </span>
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {outputCounts[k] || 0} {outputCounts[k] === 1 ? "document" : "documents"}
                      </span>
                    </label>
                  )
                })}
              </div>

              <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2.5 text-xs">
                <span className="text-muted-foreground">
                  {outputDialog === "print" ? "Will print" : "Will export"}{" "}
                  <span className="font-semibold text-foreground">{outputDocs.length}</span>{" "}
                  {outputDocs.length === 1 ? "document" : "documents"}
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {formatPeso(outputDocs.reduce((sum, d) => sum + (d.amount || 0), 0))}
                </span>
              </div>
              {search.trim() ? (
                <p className="text-[11px] text-muted-foreground">
                  Your search &quot;{search.trim()}&quot; is also applied.
                </p>
              ) : null}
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
                disabled={outputStatuses.length === 0}
                onClick={() => {
                  const kind = outputDialog
                  setOutputDialog(null)
                  if (kind === "print") printReport(outputDocs, outputStatuses)
                  else void exportExcel(outputDocs, outputStatuses)
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-sm font-medium shadow-xs transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  outputDialog === "print"
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "bg-success text-white hover:bg-success/90"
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
