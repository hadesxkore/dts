/** Date / formatting helpers shared by the report pages. */

/* ---------------------------------------------------------------- helpers */

export type DateMode = "single" | "range" | "multiple"

export const MAX_MULTIPLE_DATES = 31
const NBSP = String.fromCharCode(160)

const pad = (n: number) => String(n).padStart(2, "0")
export const toDayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromDayKey = (key: string) => new Date(`${key}T00:00:00`)
export const addDays = (d: Date, n: number) => {
  const c = new Date(d)
  c.setDate(c.getDate() + n)
  return c
}
export const formatDay = (key: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) =>
  fromDayKey(key).toLocaleDateString(undefined, opts)
export const formatPeso = (n: number) =>
  `₱${NBSP}${(Number.isFinite(n) ? n : 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const escapeHtml = (s: string) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string)

export const REPORT_INPUT =
  "h-9 rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"

export type DateSelection = {
  mode: DateMode
  singleDate: string
  fromDate: string
  toDate: string
  multiDates: string[]
}

export function validateDateSelection(sel: DateSelection): string | null {
  if (sel.mode === "single") return sel.singleDate ? null : "Please select a date."
  if (sel.mode === "range") {
    if (!sel.fromDate || !sel.toDate) return "Please select a start and end date."
    if (sel.fromDate > sel.toDate) return "The start date must be on or before the end date."
    const span = Math.round((fromDayKey(sel.toDate).getTime() - fromDayKey(sel.fromDate).getTime()) / 86400000) + 1
    if (span > 366) return "The date range cannot exceed 366 days."
    return null
  }
  return sel.multiDates.length ? null : "Please add at least one date."
}

export function dateSelectionParams(sel: DateSelection): URLSearchParams {
  const p = new URLSearchParams()
  p.set("mode", sel.mode)
  p.set("tz", String(new Date().getTimezoneOffset()))
  if (sel.mode === "single") p.set("date", sel.singleDate)
  else if (sel.mode === "range") {
    p.set("from", sel.fromDate)
    p.set("to", sel.toDate)
  } else p.set("dates", [...sel.multiDates].sort().join(","))
  return p
}

export function periodLabelFor(mode: DateMode, days: string[]): string {
  if (!days.length) return ""
  if (mode === "single" || days.length === 1) return formatDay(days[0], { month: "long", day: "numeric", year: "numeric" })
  if (mode === "range") return `${formatDay(days[0])} – ${formatDay(days[days.length - 1])}`
  return `${days.length} selected dates`
}

/** The report period, shared by the admin End User and Procurement reports. */
export type ReportPeriodProps = {
  dates: DateSelection
  setDates: (d: DateSelection) => void
  pendingDate: string
  setPendingDate: (d: string) => void
}
