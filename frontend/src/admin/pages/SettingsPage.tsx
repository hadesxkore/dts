import {
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  CircleCheck,
  CircleX,
  Clock,
  Copy,
  Eye,
  FileText,
  Hourglass,
  KeyRound,
  LayoutTemplate,
  LoaderCircle,
  Plus,
  Repeat,
  RotateCcw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { setWorkSettings } from "@/lib/workingTime"
import { refreshEnabledTemplates, setEnabledTemplates, useEnabledTemplates } from "@/lib/templateSettings"
import DvTemplatePreview, { type DvTemplateModel } from "../../components/DvTemplatePreview"
import ObrTemplatePreview, { type ObrTemplateModel } from "../../components/ObrTemplatePreview"
import PrTemplatePreview from "../../components/PrTemplatePreview"
import PoTemplatePreview, { type PoTemplateModel } from "../../components/PoTemplatePreview"
import { toast } from "../../lib/toast"

type SettingsTab =
  | "pr-and-obr"
  | "default-schedule"
  | "special-dates"
  | "change-password"

type TemplateType = "PR" | "OBR" | "DV" | "PO"

export type PrTemplateModel = {
  items?: Array<{
    itemNo: string
    unit: string
    description: string
    quantity: string
    unitCost: string
    totalCost: string
  }>
  trackingNo?: string
  fund: string
  department: string
  section: string
  prNo: string
  date: string
  fpp: string
  purpose: string
  requestedByName: string
  requestedByDesignation: string
  cashAvailabilityName: string
  cashAvailabilityDesignation: string
  approvedByName: string
  approvedByDesignation: string
  status?: string
  logs?: Array<{ label?: string; byOffice?: string;[key: string]: any }>
  hasPr?: boolean
  hasObr?: boolean
}

type WeekdayKey = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday"

type DaySchedule = {
  enabled: boolean
  from: string
  to: string
}

type SpecialDateSection = "recurrent" | "non-recurrent"

type SpecialDateEntry = {
  id: string
  date: string
  from: string | null
  to: string | null
  description: string
  section: SpecialDateSection
}

const WEEKDAYS: Array<{ key: WeekdayKey; label: string; short: string }> = [
  { key: "monday", label: "Monday", short: "MON" },
  { key: "tuesday", label: "Tuesday", short: "TUE" },
  { key: "wednesday", label: "Wednesday", short: "WED" },
  { key: "thursday", label: "Thursday", short: "THU" },
  { key: "friday", label: "Friday", short: "FRI" },
  { key: "saturday", label: "Saturday", short: "SAT" },
  { key: "sunday", label: "Sunday", short: "SUN" },
]

const TEMPLATE_CARDS: Array<{ type: TemplateType; name: string; description: string; paper: string; tone: string }> = [
  { type: "PR", name: "Purchase Request", description: "Item list, quantities and signatories submitted by the requesting office.", paper: "Appendix 47 · Letter", tone: "bg-primary/10 text-primary" },
  { type: "OBR", name: "Obligation Request", description: "Budget obligation, responsibility center, account code and certifications.", paper: "Letter", tone: "bg-success/10 text-success" },
  { type: "PO", name: "Purchase Order", description: "Supplier, delivery terms and items awarded for the purchase.", paper: "Letter", tone: "bg-warning/12 text-warning" },
  { type: "DV", name: "Disbursement Voucher", description: "Payee, amount and approvals for releasing payment.", paper: "Letter", tone: "bg-info/10 text-info" },
]

const SETTINGS_INPUT =
  "h-9 rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-xs transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-60"

/** Minutes since midnight of an "HH:MM" time (NaN when invalid). */
function timeToMinutes(t: string | null | undefined): number {
  const m = /^([0-9]{1,2}):([0-9]{2})$/.exec(String(t || ""))
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN
}

/** Minutes between two "HH:MM" times (0 when invalid). */
function minutesBetween(from: string, to: string): number {
  const diff = timeToMinutes(to) - timeToMinutes(from)
  return Number.isFinite(diff) && diff > 0 ? diff : 0
}

/** "17:00" → "5:00 PM". */
function formatTime(t: string | null | undefined): string {
  const mins = timeToMinutes(t)
  if (!Number.isFinite(mins)) return "--"
  const h = Math.floor(mins / 60)
  const m = String(mins % 60).padStart(2, "0")
  return `${h % 12 || 12}:${m} ${h >= 12 ? "PM" : "AM"}`
}

/** 90 → "1h 30m", 480 → "8 hrs". */
function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (!m) return `${h} ${h === 1 ? "hr" : "hrs"}`
  return h ? `${h}h ${m}m` : `${m}m`
}

/** "Labor Day (Regular Holiday)" → { name: "Labor Day", kind: "Regular Holiday" }. */
function splitSpecialDateDescription(description: string): { name: string; kind: string | null } {
  const m = /^(.*\S)\s*\(([^()]+)\)\s*$/.exec(description || "")
  return m ? { name: m[1], kind: m[2] } : { name: description, kind: null }
}

function specialDateKindTone(kind: string): string {
  const k = kind.toLowerCase()
  if (k.includes("regular")) return "bg-destructive/10 text-destructive"
  if (k.includes("working") && !k.includes("non-working")) return "bg-success/10 text-success"
  return "bg-warning/12 text-warning"
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
        checked ? "bg-primary" : "bg-muted-foreground/25"
      }`}
    >
      <span className={`inline-block size-5 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  )
}

const RAW_API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api'
const API_URL = RAW_API_URL.replace(/\/$/, '').endsWith('/api')
  ? RAW_API_URL.replace(/\/$/, '')
  : `${RAW_API_URL.replace(/\/$/, '')}/api`


const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

/** Today in Philippine time as "YYYY-MM-DD". */
function manilaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
}

/** Month bucket of a special date: "MM" for recurrent dates, "YYYY-MM" for one-time dates. */
function specialDateMonthKey(date: string, section: SpecialDateSection): string {
  if (section === "recurrent") return date.length === 10 ? date.slice(5, 7) : date.slice(0, 2)
  return date.slice(0, 7)
}

function currentMonthKey(section: SpecialDateSection): string {
  return specialDateMonthKey(manilaToday(), section)
}

function isSpecialDateToday(d: { date: string; section: SpecialDateSection }): boolean {
  const today = manilaToday()
  if (d.section === "recurrent") return (d.date.length === 10 ? d.date.slice(5) : d.date) === today.slice(5)
  return d.date === today
}

/** Already-sorted special dates split into month groups, in order. */
function groupSpecialDatesByMonth<T extends { date: string }>(items: T[], section: SpecialDateSection) {
  const groups: { key: string; label: string; items: T[] }[] = []
  for (const item of items) {
    const key = specialDateMonthKey(item.date, section)
    let g = groups[groups.length - 1]
    if (!g || g.key !== key) {
      const month = MONTH_NAMES[parseInt(section === "recurrent" ? key : key.slice(5), 10) - 1] ?? "Unknown"
      g = { key, label: section === "recurrent" ? month : `${month} ${key.slice(0, 4)}`, items: [] }
      groups.push(g)
    }
    g.items.push(item)
  }
  return groups
}

export default function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>("pr-and-obr")
  const [activeTemplate, setActiveTemplate] = useState<TemplateType | null>(null)
  const [obrModel, setObrModel] = useState<ObrTemplateModel>({
    payee: "PR",
    office: "N/A",
    address: "N/A",
    obrNo: "100-26-",
    date: "",
    fund: "",
    certifiedAName: "$DEPARTMENTHEAD",
    certifiedAPosition: "$designation",
    certifiedBName: "EDUARDO D. BANZON",
    certifiedBPosition: "Provincial Budget Officer",
  })
  const [prModel, setPrModel] = useState<PrTemplateModel>({
    fund: "",
    department: "",
    section: "",
    prNo: "",
    date: "",
    fpp: "",
    purpose: "",
    requestedByName: "$DEPARTMENTHEAD",
    requestedByDesignation: "$designation",
    cashAvailabilityName: "ALICIA R. MAGPANTAY",
    cashAvailabilityDesignation: "Provincial Treasurer",
    approvedByName: "JOSE ENRIQUE S. GARCIA III",
    approvedByDesignation: "Provincial Governor",
  })

  const [dvModel, setDvModel] = useState<DvTemplateModel>({
    certifiedAName: "$DEPARTMENTHEAD",
    certifiedAPosition: "$designation",
    certifiedBName: "MYRNA B. ROMAN",
    certifiedBPosition: "Acting Provincial Accountant",
    certifiedCName: "ALICIA R. MAGPANTAY",
    certifiedCPosition: "Provincial Treasurer",
    approvedForPaymentName: "MA. CRISTINA M. GARCIA",
    approvedForPaymentPosition: "Acting - Provincial Governor",
    certifiedCorrectName: "MYRNA B. ROMAN",
    certifiedCorrectPosition: "Acting Provincial Accountant",
  })

  const [poModel, setPoModel] = useState<PoTemplateModel>({
    supplier: "",
    address: "",
    tin: "",
    poNo: "",
    date: "",
    modeOfProcurement: "",
    prNo: "",
    placeOfDelivery: "",
    dateOfDelivery: "",
    deliveryTerm: "",
    paymentTerm: "",
    items: [],
    approvedByName: "JOSE ENRIQUE S. GARCIA III",
    approvedByDesignation: "PROVINCIAL GOVERNOR",
    conformeSupplierName: "",
    conformeDate: "",
    sanggunianResolutionNo: "",
    secretaryName: "",
    secretaryDate: "",
  })

  const [defaultSchedule, setDefaultSchedule] = useState<Record<WeekdayKey, DaySchedule>>({
    monday: { enabled: true, from: '08:00', to: '17:00' },
    tuesday: { enabled: true, from: '08:00', to: '17:00' },
    wednesday: { enabled: true, from: '08:00', to: '17:00' },
    thursday: { enabled: true, from: '08:00', to: '17:00' },
    friday: { enabled: true, from: '08:00', to: '17:00' },
    saturday: { enabled: false, from: '', to: '' },
    sunday: { enabled: false, from: '', to: '' },
  })
  const [scheduleSaving, setScheduleSaving] = useState(false)
  // Last saved schedule, to show unsaved changes and to discard them.
  const [savedSchedule, setSavedSchedule] = useState(defaultSchedule)
  const scheduleDirty = JSON.stringify(defaultSchedule) !== JSON.stringify(savedSchedule)

  // Load persisted schedule from API
  useEffect(() => {
    fetch(`${API_URL}/settings/schedule`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.defaultSchedule) {
          setDefaultSchedule(data.defaultSchedule)
          setSavedSchedule(data.defaultSchedule)
        }
      })
      .catch(() => { /* ignore – use default */ })
  }, [])

  // Settings → Templates: on/off switch per template (off = hidden on every page)
  const enabledTemplates = useEnabledTemplates()
  const [templateSaving, setTemplateSaving] = useState<TemplateType | null>(null)

  async function toggleTemplate(type: TemplateType) {
    const on = !enabledTemplates[type]
    setTemplateSaving(type)
    setEnabledTemplates({ [type]: on })
    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`${API_URL}/settings/templates`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ enabledTemplates: { [type]: on } }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || 'Failed to save.')
      if (data.enabledTemplates) setEnabledTemplates(data.enabledTemplates)
      toast.success(on ? `${type} is now shown.` : `${type} is now hidden.`)
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : 'Could not save. Please try again.')
      void refreshEnabledTemplates()
    } finally {
      setTemplateSaving(null)
    }
  }

  async function saveSchedule() {
    setScheduleSaving(true)
    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`${API_URL}/settings/schedule`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ defaultSchedule }),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        toast.error(errData.message || 'Failed to save schedule.')
      } else {
        setWorkSettings({ schedule: defaultSchedule })
        setSavedSchedule(defaultSchedule)
        toast.success('Schedule saved. Deadlines now count only these working hours.')
      }
    } catch {
      toast.error('Network error. Could not save schedule.')
    } finally {
      setScheduleSaving(false)
    }
  }

  const [specialDates, setSpecialDates] = useState<SpecialDateEntry[]>([])
  const [isAddSpecialDateOpen, setIsAddSpecialDateOpen] = useState(false)
  const [specialDateDraft, setSpecialDateDraft] = useState<{
    date: string
    from: string
    to: string
    description: string
    section: SpecialDateSection
    noWorkSchedule: boolean
  }>({
    date: "",
    from: "",
    to: "",
    description: "",
    section: "recurrent",
    noWorkSchedule: false,
  })
  const [specialDateDraftError, setSpecialDateDraftError] = useState<string | null>(null)

  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmNewPassword, setConfirmNewPassword] = useState("")
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [showPasswords, setShowPasswords] = useState(false)

  async function updatePassword() {
    if (!currentPassword || !newPassword || !confirmNewPassword) {
      toast.error("Please fill in all password fields.")
      return
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.")
      return
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("New passwords do not match.")
      return
    }

    setPasswordSaving(true)
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`${API_URL}/auth/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.message || "Failed to update password.")
        return
      }
      toast.success("Password updated successfully.")
      setCurrentPassword("")
      setNewPassword("")
      setConfirmNewPassword("")
    } catch {
      toast.error("Network error. Could not update password.")
    } finally {
      setPasswordSaving(false)
    }
  }

  // Load persisted special dates from API
  useEffect(() => {
    fetch(`${API_URL}/settings/special-dates`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (Array.isArray(data?.specialDates)) setSpecialDates(data.specialDates)
      })
      .catch(() => { })
  }, [])

  /** Saves the whole list. On failure the list on screen goes back to `previous`. */
  async function saveSpecialDates(dates: SpecialDateEntry[], previous: SpecialDateEntry[], successMessage: string) {
    setSpecialDates(dates)
    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`${API_URL}/settings/special-dates`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ specialDates: dates }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSpecialDates(previous)
        toast.error(data.message || 'Failed to save special dates.')
        return false
      }
      const saved: SpecialDateEntry[] = Array.isArray(data?.specialDates) ? data.specialDates : dates
      setSpecialDates(saved)
      setWorkSettings({ specialDates: saved })
      toast.success(successMessage)
      return true
    } catch {
      setSpecialDates(previous)
      toast.error('Network error. Could not save special dates.')
      return false
    }
  }

  const isTemplateModalOpen = activeTemplate !== null

  const tabs = useMemo(
    () => [
      { key: "pr-and-obr" as const, label: "Templates", description: "PR, OBR, PO & DV forms", icon: <LayoutTemplate className="size-4" /> },
      { key: "default-schedule" as const, label: "Default Schedule", description: "Working days & hours", icon: <Clock className="size-4" /> },
      { key: "special-dates" as const, label: "Special Dates", description: "Holidays & events", icon: <CalendarDays className="size-4" /> },
      { key: "change-password" as const, label: "Change Password", description: "Account security", icon: <KeyRound className="size-4" /> },
    ],
    []
  )

  const scheduleSummary = useMemo(() => {
    const days = WEEKDAYS.filter((d) => defaultSchedule[d.key]?.enabled)
    const minutes = days.reduce((sum, d) => sum + minutesBetween(defaultSchedule[d.key].from, defaultSchedule[d.key].to), 0)
    const ranges = new Set(days.map((d) => `${defaultSchedule[d.key].from}-${defaultSchedule[d.key].to}`))
    const first = days[0] ? defaultSchedule[days[0].key] : null
    const officeHours = !first ? "Closed" : ranges.size === 1 ? `${formatTime(first.from)} – ${formatTime(first.to)}` : "Varies by day"
    return { workingDays: days.length, hours: Math.round((minutes / 60) * 10) / 10, officeHours }
  }, [defaultSchedule])

  const passwordChecks = useMemo(
    () => [
      { label: "At least 8 characters", ok: newPassword.length >= 8 },
      { label: "Uppercase & lowercase letters", ok: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword) },
      { label: "At least one number", ok: /\d/.test(newPassword) },
      { label: "At least one symbol", ok: /[^A-Za-z0-9]/.test(newPassword) },
    ],
    [newPassword]
  )
  const passwordScore = passwordChecks.filter((c) => c.ok).length
  const passwordsMatch = confirmNewPassword.length > 0 && confirmNewPassword === newPassword

  const sortedSpecialDates = (section: SpecialDateSection) =>
    specialDates
      .filter((d) => d.section === section)
      .slice()
      .sort((a, b) => (section === "recurrent" ? a.date.slice(5).localeCompare(b.date.slice(5)) : a.date.localeCompare(b.date)))

  const deleteSpecialDate = (id: string) => {
    const next = specialDates.filter((x) => x.id !== id)
    void saveSpecialDates(next, specialDates, "Special date removed.")
  }

  const activeTabInfo = tabs.find((t) => t.key === tab) ?? tabs[0]

  return (
    <div className="w-full space-y-6">
      <header className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <SettingsIcon className="size-5" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">System Settings</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Configure print templates, working hours, special calendar dates, and account security.
          </p>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Section navigation */}
        <nav aria-label="Settings sections" className="lg:sticky lg:top-4 lg:self-start">
          <div className="flex gap-1 overflow-x-auto rounded-xl border border-border/80 bg-card p-1.5 shadow-xs lg:flex-col">
            {tabs.map((t) => {
              const isActive = tab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  aria-current={isActive ? "page" : undefined}
                  className={`group flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                    isActive ? "bg-primary/10 text-primary" : "text-foreground/80 hover:bg-muted"
                  }`}
                >
                  <span
                    className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md transition ${
                      isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground group-hover:text-foreground"
                    }`}
                  >
                    {t.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block whitespace-nowrap text-sm font-medium">{t.label}</span>
                    <span className={`hidden truncate text-[11px] lg:block ${isActive ? "text-primary/80" : "text-muted-foreground"}`}>
                      {t.description}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </nav>

        {/* Section content */}
        <section className="min-w-0 rounded-xl border border-border/80 bg-card shadow-xs">
          <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {tab === "pr-and-obr"
                  ? "Print Templates"
                  : tab === "default-schedule"
                    ? "Default Working Schedule"
                    : tab === "special-dates"
                      ? "Special Dates & Holidays"
                      : "Change Password"}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {tab === "pr-and-obr"
                  ? "Manage the official print templates used for PR, OBR, PO and DV forms across provincial departments."
                  : tab === "default-schedule"
                    ? "Official working hours per day, used for Turn-Around Time (TAT) and office deadlines."
                    : tab === "special-dates"
                      ? "Non-working holidays and custom working days that override the default schedule."
                      : "Update the password of your administrator account."}
              </p>
            </div>
            {tab === "default-schedule" ? (
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {scheduleDirty && (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/12 px-2.5 py-1 text-[11px] font-semibold text-warning">
                      <span className="size-1.5 rounded-full bg-warning" />
                      Unsaved changes
                    </span>
                    <button
                      type="button"
                      onClick={() => setDefaultSchedule(savedSchedule)}
                      disabled={scheduleSaving}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-input bg-card px-3 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted disabled:opacity-60"
                    >
                      <RotateCcw className="size-4" />
                      Discard
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={saveSchedule}
                  disabled={scheduleSaving || !scheduleDirty}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {scheduleSaving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
                  {scheduleSaving ? "Saving…" : "Save Schedule"}
                </button>
              </div>
            ) : tab === "special-dates" ? (
              <button
                type="button"
                onClick={() => {
                  setSpecialDateDraft({ date: "", from: "08:00", to: "17:00", description: "", section: "recurrent", noWorkSchedule: false })
                  setSpecialDateDraftError(null)
                  setIsAddSpecialDateOpen(true)
                }}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90"
              >
                <Plus className="size-4" />
                Add Date
              </button>
            ) : null}
          </div>

          <div className="p-5 lg:p-6" aria-label={activeTabInfo.label}>
            {tab === "pr-and-obr" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {TEMPLATE_CARDS.map((c) => {
                  const on = enabledTemplates[c.type]
                  return (
                  <div
                    key={c.type}
                    className={`group flex flex-col rounded-xl border p-4 shadow-xs transition ${
                      on ? "border-border/80 bg-card hover:border-primary/40 hover:shadow-sm" : "border-dashed border-border bg-muted/30"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className={`inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${on ? c.tone : "bg-muted text-muted-foreground"}`}>
                        {c.type}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className={`text-sm font-semibold ${on ? "text-foreground" : "text-muted-foreground"}`}>{c.name}</div>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{c.description}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={`Show ${c.name}`}
                        title={on ? "Shown — click to hide" : "Hidden — click to show"}
                        disabled={templateSaving === c.type}
                        onClick={() => void toggleTemplate(c.type)}
                        className="flex shrink-0 items-center gap-1.5 disabled:opacity-60"
                      >
                        <span className={`text-[11px] font-semibold ${on ? "text-primary" : "text-muted-foreground"}`}>{on ? "On" : "Off"}</span>
                        <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${on ? "bg-primary" : "bg-muted-foreground/30"}`}>
                          <span className={`inline-block size-4 rounded-full bg-white shadow-sm transition-transform ${on ? "translate-x-[18px]" : "translate-x-0.5"}`} />
                        </span>
                      </button>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <FileText className="size-3.5" />
                        {c.paper}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTemplate(c.type)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground shadow-xs transition group-hover:border-primary/40 group-hover:text-primary hover:bg-primary/5"
                      >
                        <Eye className="size-3.5" />
                        View / Edit
                      </button>
                    </div>
                    {!on && (
                      <p className="mt-2 text-[11px] text-muted-foreground">Hidden: the {c.type} button is not shown on any page.</p>
                    )}
                  </div>
                  )
                })}
              </div>
            ) : tab === "default-schedule" ? (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { icon: <CalendarCheck className="size-4" />, label: "Working days", value: String(scheduleSummary.workingDays), unit: "of 7 days" },
                    { icon: <Hourglass className="size-4" />, label: "Hours per week", value: String(scheduleSummary.hours), unit: "hrs" },
                    { icon: <Clock className="size-4" />, label: "Office hours", value: scheduleSummary.officeHours, unit: "" },
                  ].map((s) => (
                    <div key={s.label} className="flex items-center gap-3 rounded-xl border border-border/80 bg-card px-4 py-3.5 shadow-xs">
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{s.icon}</span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{s.label}</div>
                        <div className="mt-0.5 flex items-baseline gap-1.5">
                          <span className="truncate text-lg font-semibold tabular-nums text-foreground">{s.value}</span>
                          {s.unit && <span className="text-xs text-muted-foreground">{s.unit}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="overflow-hidden rounded-xl border border-border/80">
                  <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2.5">
                    <div>
                      <div className="text-sm font-semibold text-foreground">Weekly hours</div>
                      <div className="text-[11px] text-muted-foreground">Turn a day on to set its office hours.</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDefaultSchedule((v) => {
                          const mon = v.monday
                          const next = { ...v }
                          for (const k of ["tuesday", "wednesday", "thursday", "friday"] as const) next[k] = { ...mon }
                          return next
                        })
                      }
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground shadow-xs transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                    >
                      <Copy className="size-3.5" />
                      Copy Monday to Tue–Fri
                    </button>
                  </div>

                  <div className="hidden grid-cols-[200px_300px_minmax(0,1fr)_80px] items-center gap-6 border-b border-border px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground lg:grid">
                    <span>Day</span>
                    <span>Hours</span>
                    <div className="flex justify-between normal-case tracking-normal tabular-nums">
                      {["12 AM", "6 AM", "12 PM", "6 PM", "12 AM"].map((t, i) => (
                        <span key={i}>{t}</span>
                      ))}
                    </div>
                    <span className="text-right">Total</span>
                  </div>

                  <ul className="divide-y divide-border">
                    {WEEKDAYS.map((d) => {
                      const day = defaultSchedule[d.key]
                      const mins = day.enabled ? minutesBetween(day.from, day.to) : 0
                      const invalid = day.enabled && (!day.from || !day.to || mins <= 0)
                      const start = timeToMinutes(day.from)
                      const toggleDay = () =>
                        setDefaultSchedule((v) => ({
                          ...v,
                          [d.key]: {
                            ...v[d.key],
                            enabled: !v[d.key].enabled,
                            from: !v[d.key].enabled ? v[d.key].from || "08:00" : v[d.key].from,
                            to: !v[d.key].enabled ? v[d.key].to || "17:00" : v[d.key].to,
                          },
                        }))
                      return (
                        <li
                          key={d.key}
                          className={`grid items-center gap-3 px-4 py-3 transition sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:gap-6 lg:grid-cols-[200px_300px_minmax(0,1fr)_80px] ${
                            day.enabled ? "bg-card hover:bg-muted/20" : "bg-muted/25"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Toggle checked={day.enabled} onChange={toggleDay} label={`${d.label} working day`} />
                            <div className="min-w-0">
                              <div className={`text-sm font-medium ${day.enabled ? "text-foreground" : "text-muted-foreground"}`}>{d.label}</div>
                              <div className={`text-[11px] ${day.enabled ? "text-success" : "text-muted-foreground"}`}>
                                {day.enabled ? "Working day" : "Closed"}
                              </div>
                            </div>
                          </div>

                          {day.enabled ? (
                            <div className="flex items-center gap-2">
                              <input
                                id={`${d.key}-from`}
                                type="time"
                                aria-label={`${d.label} start time`}
                                value={day.from}
                                onChange={(e) => setDefaultSchedule((v) => ({ ...v, [d.key]: { ...v[d.key], from: e.target.value } }))}
                                className={`${SETTINGS_INPUT} min-w-0 flex-1 ${invalid ? "border-destructive/50" : ""}`}
                              />
                              <span className="text-xs text-muted-foreground">to</span>
                              <input
                                id={`${d.key}-to`}
                                type="time"
                                aria-label={`${d.label} end time`}
                                value={day.to}
                                onChange={(e) => setDefaultSchedule((v) => ({ ...v, [d.key]: { ...v[d.key], to: e.target.value } }))}
                                className={`${SETTINGS_INPUT} min-w-0 flex-1 ${invalid ? "border-destructive/50" : ""}`}
                              />
                            </div>
                          ) : (
                            <div className="flex h-9 items-center rounded-lg border border-dashed border-border px-3 text-xs text-muted-foreground">
                              No office hours
                            </div>
                          )}

                          <div className="relative hidden h-2 rounded-full bg-muted lg:block" aria-hidden="true">
                            {[25, 50, 75].map((p) => (
                              <span key={p} className="absolute inset-y-0 w-px bg-border" style={{ left: `${p}%` }} />
                            ))}
                            {day.enabled && !invalid && Number.isFinite(start) && (
                              <span
                                className="absolute inset-y-0 rounded-full bg-primary"
                                style={{ left: `${(start / 1440) * 100}%`, width: `${(mins / 1440) * 100}%` }}
                              />
                            )}
                          </div>

                          <div className={`text-sm tabular-nums sm:text-right ${invalid ? "text-destructive" : day.enabled ? "font-medium text-foreground" : "text-muted-foreground"}`}>
                            {!day.enabled ? "—" : invalid ? "Check times" : formatDuration(mins)}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            ) : tab === "special-dates" ? (
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
                {(
                  [
                    { section: "recurrent" as const, title: "Recurrent", subtitle: "Repeats every year", icon: <Repeat className="size-4" />, tone: "bg-primary/10 text-primary" },
                    { section: "non-recurrent" as const, title: "One-time", subtitle: "Declared for a specific date", icon: <CalendarDays className="size-4" />, tone: "bg-success/10 text-success" },
                  ]
                ).map((group) => {
                  const items = sortedSpecialDates(group.section)
                  return (
                    <div
                      key={group.section}
                      className={`@container overflow-hidden rounded-xl border border-border/80 ${group.section === "non-recurrent" ? "xl:sticky xl:top-4" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className={`inline-flex size-8 items-center justify-center rounded-lg ${group.tone}`}>{group.icon}</span>
                          <div>
                            <div className="text-sm font-semibold text-foreground">{group.title}</div>
                            <div className="text-[11px] text-muted-foreground">{group.subtitle}</div>
                          </div>
                        </div>
                        <span className="rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground ring-1 ring-border">
                          {items.length} {items.length === 1 ? "date" : "dates"}
                        </span>
                      </div>

                      {items.length === 0 ? (
                        <div className="flex flex-col items-center px-4 py-8 text-center">
                          <span className="inline-flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                            <CalendarOff className="size-5" />
                          </span>
                          <div className="mt-2 text-sm font-medium text-foreground">No {group.title.toLowerCase()} dates yet</div>
                          <div className="mt-0.5 text-xs text-muted-foreground">Use “Add Date” to create one.</div>
                        </div>
                      ) : (
                        <div>
                          {groupSpecialDatesByMonth(items, group.section).map((m) => {
                            const isCurrent = m.key === currentMonthKey(group.section)
                            return (
                              <section key={m.key} className={isCurrent ? "border-l-[3px] border-primary" : "border-l-[3px] border-transparent"}>
                                <div
                                  className={`flex items-center justify-between gap-2 border-b border-border px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide ${
                                    isCurrent ? "bg-primary/10 text-primary" : "bg-muted/30 text-muted-foreground"
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    {m.label}
                                    {isCurrent && (
                                      <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-primary-foreground">This month</span>
                                    )}
                                  </span>
                                  <span className="font-medium normal-case tracking-normal tabular-nums">
                                    {m.items.length} {m.items.length === 1 ? "date" : "dates"}
                                  </span>
                                </div>
                                <ul className="divide-y divide-border border-b border-border">
                                  {m.items.map((d) => {
                                    const dt = new Date(`${d.date}T00:00:00`)
                                    const valid = Number.isFinite(dt.getTime())
                                    const { name, kind } = splitSpecialDateDescription(d.description)
                                    return (
                                      <li key={d.id} className={`group flex items-center gap-3 px-4 py-3 transition hover:bg-muted/30 ${isCurrent ? "bg-primary/[0.03]" : ""}`}>
                                        <div className="flex w-12 shrink-0 flex-col items-center overflow-hidden rounded-lg border border-border bg-card text-center">
                                          <span className="w-full bg-primary/10 py-0.5 text-[10px] font-semibold uppercase text-primary">
                                            {valid ? dt.toLocaleDateString(undefined, { month: "short" }) : "—"}
                                          </span>
                                          <span className="py-0.5 text-base font-bold leading-tight text-foreground">{valid ? dt.getDate() : "?"}</span>
                                        </div>
                                        <div className="min-w-0 flex-1 @lg:flex @lg:items-center @lg:justify-between @lg:gap-4">
                                          <div className="min-w-0">
                                            <div className="flex min-w-0 items-center gap-2">
                                              <span className="truncate text-sm font-medium text-foreground" title={name}>{name || "Untitled event"}</span>
                                              {isSpecialDateToday(d) && (
                                                <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">Today</span>
                                              )}
                                            </div>
                                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                                              {valid
                                                ? group.section === "recurrent"
                                                  ? `Every ${dt.toLocaleDateString(undefined, { month: "long", day: "numeric" })}`
                                                  : dt.toLocaleDateString(undefined, { weekday: "short", month: "long", day: "numeric", year: "numeric" })
                                                : d.date}
                                            </div>
                                          </div>
                                          <div className="mt-1.5 flex shrink-0 flex-wrap items-center gap-1.5 @lg:mt-0 @lg:justify-end">
                                            {kind && (
                                              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${specialDateKindTone(kind)}`}>
                                                {kind}
                                              </span>
                                            )}
                                            {!d.from && !d.to ? (
                                              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                                No work
                                              </span>
                                            ) : (
                                              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-foreground/80">
                                                <Clock className="size-3" />
                                                {formatTime(d.from)} – {formatTime(d.to)}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => deleteSpecialDate(d.id)}
                                          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                                          title="Remove date"
                                          aria-label={`Remove ${d.description || d.date}`}
                                        >
                                          <Trash2 className="size-4" />
                                        </button>
                                      </li>
                                    )
                                  })}
                                </ul>
                              </section>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void updatePassword()
                  }}
                >
                  {(
                    [
                      { id: "current-password", label: "Current password", value: currentPassword, set: setCurrentPassword, auto: "current-password" },
                      { id: "new-password", label: "New password", value: newPassword, set: setNewPassword, auto: "new-password" },
                      { id: "confirm-new-password", label: "Confirm new password", value: confirmNewPassword, set: setConfirmNewPassword, auto: "new-password" },
                    ]
                  ).map((f) => (
                    <div key={f.id} className="space-y-1.5">
                      <label htmlFor={f.id} className="text-xs font-medium text-foreground/80">
                        {f.label}
                      </label>
                      <div className="relative">
                        <input
                          id={f.id}
                          type={showPasswords ? "text" : "password"}
                          autoComplete={f.auto}
                          value={f.value}
                          onChange={(e) => f.set(e.target.value)}
                          className={`${SETTINGS_INPUT} w-full pr-10 ${
                            f.id === "confirm-new-password" && confirmNewPassword && !passwordsMatch ? "border-destructive/50" : ""
                          }`}
                        />
                        {f.id === "confirm-new-password" && confirmNewPassword ? (
                          <span className={`absolute right-3 top-1/2 -translate-y-1/2 ${passwordsMatch ? "text-success" : "text-destructive"}`}>
                            {passwordsMatch ? <CircleCheck className="size-4" /> : <CircleX className="size-4" />}
                          </span>
                        ) : null}
                      </div>
                      {f.id === "new-password" && newPassword ? (
                        <div className="flex items-center gap-2 pt-1">
                          <div className="flex flex-1 gap-1">
                            {[0, 1, 2, 3].map((i) => (
                              <span
                                key={i}
                                className={`h-1.5 flex-1 rounded-full ${
                                  i < passwordScore
                                    ? passwordScore <= 1
                                      ? "bg-destructive"
                                      : passwordScore <= 2
                                        ? "bg-warning"
                                        : "bg-success"
                                    : "bg-muted"
                                }`}
                              />
                            ))}
                          </div>
                          <span className="w-12 text-right text-[11px] font-medium text-muted-foreground">
                            {passwordScore <= 1 ? "Weak" : passwordScore <= 2 ? "Fair" : passwordScore === 3 ? "Good" : "Strong"}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={showPasswords}
                        onChange={(e) => setShowPasswords(e.target.checked)}
                        className="size-3.5 accent-primary"
                      />
                      Show passwords
                    </label>
                    <button
                      type="submit"
                      disabled={passwordSaving || !currentPassword || newPassword.length < 8 || !passwordsMatch}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {passwordSaving ? <LoaderCircle className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
                      {passwordSaving ? "Updating…" : "Update Password"}
                    </button>
                  </div>
                </form>

                <aside className="h-fit rounded-xl border border-border/80 bg-muted/30 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <ShieldCheck className="size-4 text-primary" />
                    Password requirements
                  </div>
                  <ul className="mt-3 space-y-2">
                    {passwordChecks.map((c) => (
                      <li key={c.label} className={`flex items-center gap-2 text-xs ${c.ok ? "text-success" : "text-muted-foreground"}`}>
                        {c.ok ? <CircleCheck className="size-3.5 shrink-0" /> : <span className="size-3.5 shrink-0 rounded-full border border-border" />}
                        {c.label}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
                    Avoid predictable patterns or personal names, and never share administrator credentials with unauthorized staff.
                  </p>
                </aside>
              </div>
            )}
          </div>
        </section>
      </div>

      {isTemplateModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) {
              setActiveTemplate(null)
            }
          }}
        >
          <div className="flex h-[80vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 lg:px-6">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">
                  {activeTemplate === "PR"
                    ? "Purchase Request (PR) Template"
                    : activeTemplate === "OBR"
                    ? "Obligation Request (OBR) Template"
                    : activeTemplate === "PO"
                    ? "Purchase Order (PO) Template"
                    : "Disbursement Voucher (DV) Template"}
                </div>
                <div className="truncate text-xs text-muted-foreground">Edit template details and settings</div>
              </div>
            </div>

            <div className="grid flex-1 gap-0 overflow-hidden lg:grid-cols-[1fr_360px]">
              <div className="h-full overflow-auto bg-muted/50 p-4 lg:p-6">
                {activeTemplate === "OBR" ? (
                  <ObrTemplatePreview model={obrModel} />
                ) : activeTemplate === "PR" ? (
                  <PrTemplatePreview model={prModel} />
                ) : activeTemplate === "DV" ? (
                  <DvTemplatePreview model={dvModel} />
                ) : activeTemplate === "PO" ? (
                  <PoTemplatePreview model={poModel} />
                ) : (
                  <div className="mx-auto w-full max-w-3xl rounded-lg border border-border bg-card p-4 shadow-sm">
                    <div className="aspect-3/4 w-full rounded-lg border border-border bg-card" />
                    <div className="mt-3 text-xs text-muted-foreground">
                      Preview placeholder.
                    </div>
                  </div>
                )}
              </div>

              <div className="h-full overflow-auto border-l border-border bg-card p-4 lg:p-6">
                {activeTemplate === "OBR" ? (
                  <div>
                    <div className="text-sm font-semibold">Editor</div>
                    <div className="mt-1 text-sm text-muted-foreground">Edit OBR details.</div>

                    <div className="mt-4 grid gap-3">
                      <div className="grid gap-2">
                        <label htmlFor="obr-no" className="text-xs font-medium text-muted-foreground">
                          OBR No.
                        </label>
                        <input
                          id="obr-no"
                          className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                          value={obrModel.obrNo}
                          onChange={(e) => setObrModel((v) => ({ ...v, obrNo: e.target.value }))}
                        />
                      </div>

                      <div className="grid gap-2">
                        <label htmlFor="obr-payee" className="text-xs font-medium text-muted-foreground">
                          Payee
                        </label>
                        <input
                          id="obr-payee"
                          className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                          value={obrModel.payee}
                          onChange={(e) => setObrModel((v) => ({ ...v, payee: e.target.value }))}
                        />
                      </div>

                      <div className="grid gap-2">
                        <label htmlFor="obr-office" className="text-xs font-medium text-muted-foreground">
                          Office
                        </label>
                        <input
                          id="obr-office"
                          className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                          value={obrModel.office}
                          onChange={(e) => setObrModel((v) => ({ ...v, office: e.target.value }))}
                        />
                      </div>

                      <div className="grid gap-2">
                        <label htmlFor="obr-address" className="text-xs font-medium text-muted-foreground">
                          Address
                        </label>
                        <input
                          id="obr-address"
                          className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                          value={obrModel.address}
                          onChange={(e) => setObrModel((v) => ({ ...v, address: e.target.value }))}
                        />
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Certified A</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="obr-certified-a-name" className="text-xs font-medium text-muted-foreground">
                            Printed name
                          </label>
                          <input
                            id="obr-certified-a-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={obrModel.certifiedAName}
                            onChange={(e) => setObrModel((v) => ({ ...v, certifiedAName: e.target.value }))}
                          />
                          <label htmlFor="obr-certified-a-position" className="text-xs font-medium text-muted-foreground">
                            Position
                          </label>
                          <input
                            id="obr-certified-a-position"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={obrModel.certifiedAPosition}
                            onChange={(e) => setObrModel((v) => ({ ...v, certifiedAPosition: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Certified B</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="obr-certified-b-name" className="text-xs font-medium text-muted-foreground">
                            Printed name
                          </label>
                          <input
                            id="obr-certified-b-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={obrModel.certifiedBName}
                            onChange={(e) => setObrModel((v) => ({ ...v, certifiedBName: e.target.value }))}
                          />
                          <label htmlFor="obr-certified-b-position" className="text-xs font-medium text-muted-foreground">
                            Position
                          </label>
                          <input
                            id="obr-certified-b-position"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={obrModel.certifiedBPosition}
                            onChange={(e) => setObrModel((v) => ({ ...v, certifiedBPosition: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus:outline-none focus-visible:outline-none"
                        >
                          Save changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTemplate(null)}
                          className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-medium shadow-sm transition-colors hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                ) : activeTemplate === "PR" ? (
                  <div>
                    <div className="text-sm font-semibold">Editor</div>
                    <div className="mt-1 text-sm text-muted-foreground">Edit PR details.</div>

                    <div className="mt-4 grid gap-3">
                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Requested by</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="pr-requested-name" className="text-xs font-medium text-muted-foreground">
                            Printed name
                          </label>
                          <input
                            id="pr-requested-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                            value={prModel.requestedByName}
                            disabled
                          />
                          <label htmlFor="pr-requested-desig" className="text-xs font-medium text-muted-foreground">
                            Designation
                          </label>
                          <input
                            id="pr-requested-desig"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                            value={prModel.requestedByDesignation}
                            disabled
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Cash Availability</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="pr-cash-name" className="text-xs font-medium text-muted-foreground">
                            Printed name
                          </label>
                          <input
                            id="pr-cash-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={prModel.cashAvailabilityName}
                            onChange={(e) => setPrModel((v) => ({ ...v, cashAvailabilityName: e.target.value }))}
                          />
                          <label htmlFor="pr-cash-desig" className="text-xs font-medium text-muted-foreground">
                            Designation
                          </label>
                          <input
                            id="pr-cash-desig"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={prModel.cashAvailabilityDesignation}
                            onChange={(e) => setPrModel((v) => ({ ...v, cashAvailabilityDesignation: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Approved by</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="pr-approved-name" className="text-xs font-medium text-muted-foreground">
                            Printed name
                          </label>
                          <input
                            id="pr-approved-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={prModel.approvedByName}
                            onChange={(e) => setPrModel((v) => ({ ...v, approvedByName: e.target.value }))}
                          />
                          <label htmlFor="pr-approved-desig" className="text-xs font-medium text-muted-foreground">
                            Designation
                          </label>
                          <input
                            id="pr-approved-desig"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={prModel.approvedByDesignation}
                            onChange={(e) => setPrModel((v) => ({ ...v, approvedByDesignation: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus:outline-none focus-visible:outline-none"
                        >
                          Save changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTemplate(null)}
                          className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-medium shadow-sm transition-colors hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                ) : activeTemplate === "DV" ? (
                  <div>
                    <div className="text-sm font-semibold">Editor</div>
                    <div className="mt-1 text-sm text-muted-foreground">Edit DV signatories and details.</div>

                    <div className="mt-4 grid gap-3">
                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Certified A</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="dv-certified-a-name" className="text-xs font-medium text-muted-foreground">Printed name</label>
                          <input
                            id="dv-certified-a-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.certifiedAName}
                            onChange={(e) => setDvModel((v) => ({ ...v, certifiedAName: e.target.value }))}
                          />
                          <label htmlFor="dv-certified-a-pos" className="text-xs font-medium text-muted-foreground">Position</label>
                          <input
                            id="dv-certified-a-pos"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.certifiedAPosition}
                            onChange={(e) => setDvModel((v) => ({ ...v, certifiedAPosition: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Certified B</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="dv-certified-b-name" className="text-xs font-medium text-muted-foreground">Printed name</label>
                          <input
                            id="dv-certified-b-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.certifiedBName}
                            onChange={(e) => setDvModel((v) => ({ ...v, certifiedBName: e.target.value }))}
                          />
                          <label htmlFor="dv-certified-b-pos" className="text-xs font-medium text-muted-foreground">Position</label>
                          <input
                            id="dv-certified-b-pos"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.certifiedBPosition}
                            onChange={(e) => setDvModel((v) => ({ ...v, certifiedBPosition: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Certified C – Funds Available</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="dv-certified-c-name" className="text-xs font-medium text-muted-foreground">Printed name</label>
                          <input
                            id="dv-certified-c-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.certifiedCName}
                            onChange={(e) => setDvModel((v) => ({ ...v, certifiedCName: e.target.value }))}
                          />
                          <label htmlFor="dv-certified-c-pos" className="text-xs font-medium text-muted-foreground">Position</label>
                          <input
                            id="dv-certified-c-pos"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.certifiedCPosition}
                            onChange={(e) => setDvModel((v) => ({ ...v, certifiedCPosition: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Approved for Payment (D)</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="dv-approved-name" className="text-xs font-medium text-muted-foreground">Printed name</label>
                          <input
                            id="dv-approved-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.approvedForPaymentName}
                            onChange={(e) => setDvModel((v) => ({ ...v, approvedForPaymentName: e.target.value }))}
                          />
                          <label htmlFor="dv-approved-pos" className="text-xs font-medium text-muted-foreground">Position</label>
                          <input
                            id="dv-approved-pos"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.approvedForPaymentPosition}
                            onChange={(e) => setDvModel((v) => ({ ...v, approvedForPaymentPosition: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Certified Correct (Footer)</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="dv-correct-name" className="text-xs font-medium text-muted-foreground">Printed name</label>
                          <input
                            id="dv-correct-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.certifiedCorrectName}
                            onChange={(e) => setDvModel((v) => ({ ...v, certifiedCorrectName: e.target.value }))}
                          />
                          <label htmlFor="dv-correct-pos" className="text-xs font-medium text-muted-foreground">Position</label>
                          <input
                            id="dv-correct-pos"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={dvModel.certifiedCorrectPosition}
                            onChange={(e) => setDvModel((v) => ({ ...v, certifiedCorrectPosition: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus:outline-none focus-visible:outline-none"
                        >
                          Save changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTemplate(null)}
                          className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-medium shadow-sm transition-colors hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                ) : activeTemplate === "PO" ? (
                  <div>
                    <div className="text-sm font-semibold">Editor</div>
                    <div className="mt-1 text-sm text-muted-foreground">Edit PO signatories and details.</div>

                    <div className="mt-4 grid gap-3">
                      <div className="grid gap-2">
                        <label htmlFor="po-supplier" className="text-xs font-medium text-muted-foreground">Supplier</label>
                        <input
                          id="po-supplier"
                          className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                          value={poModel.supplier ?? ""}
                          onChange={(e) => setPoModel((v) => ({ ...v, supplier: e.target.value }))}
                        />
                      </div>

                      <div className="grid gap-2">
                        <label htmlFor="po-address" className="text-xs font-medium text-muted-foreground">Supplier Address</label>
                        <input
                          id="po-address"
                          className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                          value={poModel.address ?? ""}
                          onChange={(e) => setPoModel((v) => ({ ...v, address: e.target.value }))}
                        />
                      </div>

                      <div className="grid gap-2">
                        <label htmlFor="po-mode" className="text-xs font-medium text-muted-foreground">Mode of Procurement</label>
                        <input
                          id="po-mode"
                          className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                          value={poModel.modeOfProcurement ?? ""}
                          onChange={(e) => setPoModel((v) => ({ ...v, modeOfProcurement: e.target.value }))}
                        />
                      </div>

                      <div className="grid gap-2">
                        <label htmlFor="po-delivery" className="text-xs font-medium text-muted-foreground">Place of Delivery</label>
                        <input
                          id="po-delivery"
                          className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                          value={poModel.placeOfDelivery ?? ""}
                          onChange={(e) => setPoModel((v) => ({ ...v, placeOfDelivery: e.target.value }))}
                        />
                      </div>

                      <div className="grid gap-2">
                        <label htmlFor="po-delivery-term" className="text-xs font-medium text-muted-foreground">Delivery Term</label>
                        <input
                          id="po-delivery-term"
                          className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                          value={poModel.deliveryTerm ?? ""}
                          onChange={(e) => setPoModel((v) => ({ ...v, deliveryTerm: e.target.value }))}
                        />
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Approved by</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="po-approved-name" className="text-xs font-medium text-muted-foreground">Printed name</label>
                          <input
                            id="po-approved-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={poModel.approvedByName ?? ""}
                            onChange={(e) => setPoModel((v) => ({ ...v, approvedByName: e.target.value }))}
                          />
                          <label htmlFor="po-approved-desig" className="text-xs font-medium text-muted-foreground">Designation</label>
                          <input
                            id="po-approved-desig"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={poModel.approvedByDesignation ?? ""}
                            onChange={(e) => setPoModel((v) => ({ ...v, approvedByDesignation: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-muted/50 p-3">
                        <div className="text-xs font-semibold text-foreground/80">Sanggunian Resolution</div>
                        <div className="mt-2 grid gap-2">
                          <label htmlFor="po-sanggunian-no" className="text-xs font-medium text-muted-foreground">Resolution No.</label>
                          <input
                            id="po-sanggunian-no"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={poModel.sanggunianResolutionNo ?? ""}
                            onChange={(e) => setPoModel((v) => ({ ...v, sanggunianResolutionNo: e.target.value }))}
                          />
                          <label htmlFor="po-secretary-name" className="text-xs font-medium text-muted-foreground">Secretary Name</label>
                          <input
                            id="po-secretary-name"
                            className="h-9 rounded-md border border-border bg-card px-3 text-sm shadow-sm focus:outline-none focus-visible:outline-none"
                            value={poModel.secretaryName ?? ""}
                            onChange={(e) => setPoModel((v) => ({ ...v, secretaryName: e.target.value }))}
                          />
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus:outline-none focus-visible:outline-none"
                        >
                          Save changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTemplate(null)}
                          className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-medium shadow-sm transition-colors hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="text-sm font-semibold">Editor</div>
                    <div className="mt-1 text-sm text-muted-foreground">Update template metadata and defaults.</div>
                    <div className="mt-4 grid gap-3">
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setActiveTemplate(null)}
                          className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-medium shadow-sm transition-colors hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isAddSpecialDateOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) {
              setIsAddSpecialDateOpen(false)
            }
          }}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-lg border border-border/90 bg-card shadow-lg">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <CalendarPlus className="size-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold tracking-tight text-foreground">Add Special Date / Holiday</div>
                  <div className="text-[11px] text-muted-foreground">Configure non-working or custom working days</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddSpecialDateOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground focus:outline-none"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-4 p-5">
              <div className="grid gap-1.5">
                <label htmlFor="special-date" className="text-xs font-semibold text-foreground/80">
                  Date
                </label>
                <input
                  id="special-date"
                  type="date"
                  className="h-10 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition placeholder:text-muted-foreground/75 focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                  value={specialDateDraft.date}
                  onChange={(e) => {
                    setSpecialDateDraftError(null)
                    setSpecialDateDraft((v) => ({ ...v, date: e.target.value }))
                  }}
                />
              </div>

              <div className="rounded-lg border border-border bg-muted/60 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground/80">Working Hours</span>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={specialDateDraft.noWorkSchedule}
                      className="size-3.5 rounded border-input text-primary focus:ring-ring/40"
                      onChange={(e) => {
                        setSpecialDateDraftError(null)
                        const checked = e.target.checked
                        setSpecialDateDraft((v) => ({
                          ...v,
                          noWorkSchedule: checked,
                          from: checked ? "" : v.from,
                          to: checked ? "" : v.to,
                        }))
                      }}
                    />
                    <span>No Work Schedule (All-day Holiday)</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <label htmlFor="special-from" className="text-[11px] font-medium text-muted-foreground">
                      From
                    </label>
                    <input
                      id="special-from"
                      type="time"
                      disabled={specialDateDraft.noWorkSchedule}
                      className={`h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition focus:outline-none focus:ring-2 focus:ring-ring/20 ${
                        specialDateDraft.noWorkSchedule ? "opacity-40 cursor-not-allowed bg-muted" : ""
                      }`}
                      value={specialDateDraft.from}
                      onChange={(e) => {
                        setSpecialDateDraftError(null)
                        setSpecialDateDraft((v) => ({ ...v, noWorkSchedule: false, from: e.target.value }))
                      }}
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label htmlFor="special-to" className="text-[11px] font-medium text-muted-foreground">
                      To
                    </label>
                    <input
                      id="special-to"
                      type="time"
                      disabled={specialDateDraft.noWorkSchedule}
                      className={`h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition focus:outline-none focus:ring-2 focus:ring-ring/20 ${
                        specialDateDraft.noWorkSchedule ? "opacity-40 cursor-not-allowed bg-muted" : ""
                      }`}
                      value={specialDateDraft.to}
                      onChange={(e) => {
                        setSpecialDateDraftError(null)
                        setSpecialDateDraft((v) => ({ ...v, noWorkSchedule: false, to: e.target.value }))
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="special-description" className="text-xs font-semibold text-foreground/80">
                  Description / Event Name
                </label>
                <input
                  id="special-description"
                  type="text"
                  placeholder="e.g., Araw ng Kagitingan / Provincial Holiday"
                  className="h-10 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition placeholder:text-muted-foreground/75 focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                  value={specialDateDraft.description}
                  onChange={(e) => {
                    setSpecialDateDraftError(null)
                    setSpecialDateDraft((v) => ({ ...v, description: e.target.value }))
                  }}
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="special-section" className="text-xs font-semibold text-foreground/80">
                  Category
                </label>
                <select
                  id="special-section"
                  className="h-10 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                  value={specialDateDraft.section}
                  onChange={(e) => {
                    setSpecialDateDraftError(null)
                    const v = e.target.value === "non-recurrent" ? "non-recurrent" : "recurrent"
                    setSpecialDateDraft((cur) => ({ ...cur, section: v }))
                  }}
                >
                  <option value="recurrent">Recurrent (Repeats Every Year)</option>
                  <option value="non-recurrent">Non-recurrent (One-time Event)</option>
                </select>
              </div>

              {specialDateDraftError ? (
                <div className="rounded-lg border border-destructive/25 bg-destructive/8 p-3 text-xs font-medium text-destructive flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-destructive shrink-0" />
                  {specialDateDraftError}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsAddSpecialDateOpen(false)}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-card px-4 text-xs font-semibold text-foreground/80 shadow-sm transition hover:bg-muted/50 focus:outline-none active:scale-95"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!specialDateDraft.date) {
                      setSpecialDateDraftError("Date is required.")
                      return
                    }
                    if (!specialDateDraft.noWorkSchedule) {
                      if (!specialDateDraft.from || !specialDateDraft.to) {
                        setSpecialDateDraftError("From and To are required unless No Work Schedule is selected.")
                        return
                      }
                      if (specialDateDraft.to <= specialDateDraft.from) {
                        setSpecialDateDraftError("To must be later than From.")
                        return
                      }
                    }

                    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`
                    const newEntry: SpecialDateEntry = {
                      id,
                      date: specialDateDraft.date,
                      from: specialDateDraft.noWorkSchedule ? null : specialDateDraft.from,
                      to: specialDateDraft.noWorkSchedule ? null : specialDateDraft.to,
                      description: specialDateDraft.description,
                      section: specialDateDraft.section,
                    }
                    const next = [...specialDates, newEntry]
                    void saveSpecialDates(next, specialDates, "Special date saved.")
                    setIsAddSpecialDateOpen(false)
                  }}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-primary/90 focus:outline-none active:scale-95"
                >
                  <Plus className="size-3.5" />
                  Save Date
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
