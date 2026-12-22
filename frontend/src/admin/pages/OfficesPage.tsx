import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import {
  Archive,
  ArchiveRestore,
  Building2,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  Eye,
  Inbox,
  Landmark,
  ListChecks,
  LoaderCircle,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react"
import EndUsersPage from "./EndUsersPage"
import ProcurementUsersPage from "./ProcurementUsersPage"
import DepartmentsList from "./DepartmentsList"
import SourceOfFundsList from "./SourceOfFundsList"
import OfficeTasksList from "./OfficeTasksList"
import { toast } from "../../lib/toast"
import { BulkActionBar, BulkDeleteModal, SelectCheckbox } from "../../components/admin/BulkSelect"
import { deleteManyByIds, useRowSelection } from "../../components/admin/bulkSelection"
import { readApiError } from "../../lib/apiErrors"

type OfficeType = "operating" | "viewing"

type OfficeStatus = "active" | "archived"

type OfficeRow = {
  id: number
  name: string
  description: string
  email: string
  head: string
  headDesignation: string
  createdAt: string
  type: OfficeType
  status: OfficeStatus
  privileges: string[]
}

type OfficeTaskStatus = "active" | "archived"

type OfficeTask = {
  id: number
  task: string
  duration: string
  status: OfficeTaskStatus
}

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

const privilegeOptions: string[] = [
  "Update PR",
  "Update CAFOA",
  "Update Amount",
  "Complete Request",
  "Update Source of Fund",
  "Update Payment Type",
  "BAC Notes",
  "Request Approval",
  "Update Supplier",
  "Office Requests",
]

type OfficesPageProps = {
  title?: string
}

type OfficesTab = "offices" | "procurement-users" | "end-users" | "departments" | "source-of-funds" | "tasks"

type OfficeFormModel = {
  name: string
  description: string
  head: string
  headDesignation: string
  type: OfficeType
}

/* ---------- Shared styles & UI helpers (module-level so inputs keep focus) ---------- */

const INPUT =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
const LABEL = "flex items-center gap-1 text-xs font-medium text-foreground/80"
const BTN_PRIMARY =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
const BTN_OUTLINE =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none"
const BTN_DANGER =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-destructive px-4 text-sm font-medium text-white shadow-xs transition hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none"

const typeBadgeClass: Record<OfficeType, string> = {
  operating: "bg-warning/12 text-warning ring-1 ring-inset ring-warning/25",
  viewing: "bg-info/10 text-info ring-1 ring-inset ring-info/25",
}

const typeLabel: Record<OfficeType, string> = { operating: "Operating", viewing: "Viewing" }

const statusBadgeClass: Record<OfficeStatus, string> = {
  active: "bg-success/10 text-success ring-1 ring-inset ring-success/25",
  archived: "bg-muted text-muted-foreground ring-1 ring-inset ring-border",
}

function Required() {
  return (
    <span className="text-destructive" aria-hidden="true">
      *
    </span>
  )
}

function StatusBadge({ status }: { status: OfficeStatus | OfficeTaskStatus }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold capitalize ${statusBadgeClass[status]}`}
    >
      <span className={`size-1.5 rounded-full ${status === "active" ? "bg-success" : "bg-muted-foreground/60"}`} />
      {status}
    </span>
  )
}

function IconAction({
  label,
  onClick,
  children,
  tone = "default",
}: {
  label: string
  onClick: () => void
  children: ReactNode
  tone?: "default" | "danger" | "success"
}) {
  const toneClass =
    tone === "danger"
      ? "text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
      : tone === "success"
        ? "text-muted-foreground hover:bg-success/10 hover:text-success"
        : "text-muted-foreground hover:bg-muted hover:text-foreground"
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`inline-flex size-8 items-center justify-center rounded-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${toneClass}`}
    >
      {children}
    </button>
  )
}

function StatCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string
  value: number
  icon: ReactNode
  tone: "primary" | "success" | "warning" | "info"
}) {
  const toneClass = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/10 text-success",
    warning: "bg-warning/12 text-warning",
    info: "bg-info/10 text-info",
  }[tone]
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border/80 bg-card p-4 shadow-xs">
      <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-lg ${toneClass}`}>{icon}</span>
      <div className="min-w-0">
        <div className="text-2xl font-semibold leading-none tabular-nums text-foreground">{value}</div>
        <div className="mt-1 truncate text-xs text-muted-foreground">{label}</div>
      </div>
    </div>
  )
}

const modalStack: symbol[] = []

function Modal({
  title,
  subtitle,
  icon,
  tone = "default",
  size = "md",
  z = "z-50",
  onClose,
  children,
  footer,
}: {
  title: string
  subtitle?: string
  icon?: ReactNode
  tone?: "default" | "danger" | "success"
  size?: "sm" | "md" | "lg" | "xl"
  z?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  // Escape closes only the top-most open modal.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])
  useEffect(() => {
    const id = Symbol("modal")
    modalStack.push(id)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && modalStack[modalStack.length - 1] === id) onCloseRef.current()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      const idx = modalStack.indexOf(id)
      if (idx >= 0) modalStack.splice(idx, 1)
    }
  }, [])

  const sizeClass = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" }[size]
  const iconTone =
    tone === "danger"
      ? "bg-destructive/10 text-destructive"
      : tone === "success"
        ? "bg-success/10 text-success"
        : "bg-primary/10 text-primary"

  return (
    <div
      className={`fixed inset-0 ${z} flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) onClose()
      }}
    >
      <div
        className={`flex max-h-[88vh] w-full ${sizeClass} flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {icon ? (
              <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${iconTone}`}>{icon}</span>
            ) : null}
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-foreground">{title}</h2>
              {subtitle ? <p className="truncate text-xs text-muted-foreground">{subtitle}</p> : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-auto">{children}</div>
        {footer ? (
          <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/40 px-5 py-3">{footer}</div>
        ) : null}
      </div>
    </div>
  )
}

function OfficeFormFields({
  idPrefix,
  model,
  onChange,
}: {
  idPrefix: string
  model: OfficeFormModel
  onChange: (patch: Partial<OfficeFormModel>) => void
}) {
  return (
    <div className="space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <label className={LABEL} htmlFor={`${idPrefix}Name`}>
            Office Name <Required />
          </label>
          <input
            id={`${idPrefix}Name`}
            value={model.name}
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder="e.g. PGSO"
            required
            autoFocus
            className={INPUT}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <label className={LABEL} htmlFor={`${idPrefix}Desc`}>
            Office Description <Required />
          </label>
          <input
            id={`${idPrefix}Desc`}
            value={model.description}
            onChange={(e) => onChange({ description: e.target.value })}
            placeholder="e.g. Provincial General Services Office"
            required
            className={INPUT}
          />
        </div>
        <div className="space-y-1.5">
          <label className={LABEL} htmlFor={`${idPrefix}Head`}>
            Office Head <Required />
          </label>
          <input
            id={`${idPrefix}Head`}
            value={model.head}
            onChange={(e) => onChange({ head: e.target.value })}
            placeholder="Full name"
            required
            className={INPUT}
          />
        </div>
        <div className="space-y-1.5">
          <label className={LABEL} htmlFor={`${idPrefix}HeadDesignation`}>
            Head Designation
          </label>
          <input
            id={`${idPrefix}HeadDesignation`}
            value={model.headDesignation}
            onChange={(e) => onChange({ headDesignation: e.target.value })}
            placeholder="e.g. Department Head"
            className={INPUT}
          />
        </div>
      </div>

      <fieldset className="space-y-1.5">
        <legend className={LABEL}>
          Office Type <Required />
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(
            [
              { value: "operating", title: "Operating", desc: "Receives, processes and routes documents.", icon: <Building2 className="size-4" /> },
              { value: "viewing", title: "Viewing", desc: "Read-only access to track documents.", icon: <Eye className="size-4" /> },
            ] as const
          ).map((opt) => {
            const selected = model.type === opt.value
            return (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                  selected ? "border-primary/50 bg-primary/5 ring-1 ring-primary/20" : "border-border hover:bg-muted/40"
                }`}
              >
                <input
                  type="radio"
                  name={`${idPrefix}Type`}
                  value={opt.value}
                  checked={selected}
                  onChange={() => onChange({ type: opt.value })}
                  className="sr-only"
                />
                <span
                  className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md ${
                    selected ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {opt.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">{opt.title}</span>
                  <span className="block text-xs text-muted-foreground">{opt.desc}</span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>
    </div>
  )
}

function DurationFields({
  idPrefix,
  value,
  unit,
  onValueChange,
  onUnitChange,
}: {
  idPrefix: string
  value: string
  unit: string
  onValueChange: (v: string) => void
  onUnitChange: (v: string) => void
}) {
  return (
    <div className="flex">
      <input
        id={`${idPrefix}DurationValue`}
        type="number"
        min="1"
        step="any"
        placeholder="1"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className={`${INPUT} rounded-r-none`}
        aria-label="Duration value"
      />
      <select
        id={`${idPrefix}DurationUnit`}
        value={unit}
        onChange={(e) => onUnitChange(e.target.value)}
        className={`${INPUT} -ml-px w-32 shrink-0 rounded-l-none px-2`}
        aria-label="Duration unit"
      >
        <option value="minutes">Minute(s)</option>
        <option value="hours">Hour(s)</option>
        <option value="days">Day(s)</option>
      </select>
    </div>
  )
}

function parseDurationParts(durationStr: string): { value: string; unit: string } {
  const s = String(durationStr || '').trim().toLowerCase()
  if (!s) return { value: "1", unit: "hours" }
  const match = s.match(/^(\d+(?:\.\d+)?)\s*(day|days|hour|hours|hr|hrs|min|mins|minute|minutes|sec|secs|second|seconds)?$/)
  if (match) {
    const val = match[1]
    const u = match[2] || "hours"
    let normalizedUnit = "hours"
    if (u.startsWith("min")) normalizedUnit = "minutes"
    else if (u.startsWith("hour") || u === "hr" || u === "hrs") normalizedUnit = "hours"
    else if (u.startsWith("day")) normalizedUnit = "days"
    return { value: val, unit: normalizedUnit }
  }
  return { value: "1", unit: "hours" }
}

function formatDurationValue(value: string | number, unit: string): string {
  const num = parseFloat(String(value))
  if (isNaN(num) || num <= 0) return ""
  const cleanUnit = (unit || "hours").toLowerCase()
  if (cleanUnit.startsWith("min")) {
    return `${num} ${num === 1 ? "minute" : "minutes"}`
  }
  if (cleanUnit.startsWith("hour") || cleanUnit === "hr" || cleanUnit === "hrs") {
    return `${num} ${num === 1 ? "hour" : "hours"}`
  }
  if (cleanUnit.startsWith("day")) {
    return `${num} ${num === 1 ? "day" : "days"}`
  }
  return `${num} ${cleanUnit}`
}

export default function OfficesPage({ title = "Offices" }: OfficesPageProps) {
  const [tab, setTab] = useState<OfficesTab>("offices")
  const [rows, setRows] = useState<OfficeRow[]>([])
  const [query, setQuery] = useState("")
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(0)
  const [statusFilter, setStatusFilter] = useState<"all" | OfficeStatus>("all")
  const [typeFilter, setTypeFilter] = useState<"all" | OfficeType>("all")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [isNewOfficeOpen, setIsNewOfficeOpen] = useState(false)
  const [editOffice, setEditOffice] = useState<OfficeRow | null>(null)
  const [isPrivilegesOpen, setIsPrivilegesOpen] = useState<OfficeRow | null>(null)

  const [emailOffice, setEmailOffice] = useState<OfficeRow | null>(null)
  const [emailValue, setEmailValue] = useState("")

  const [tasksOffice, setTasksOffice] = useState<OfficeRow | null>(null)
  const [tasksByOfficeId, setTasksByOfficeId] = useState<Record<number, OfficeTask[]>>({})
  const [taskQuery, setTaskQuery] = useState("")
  const [taskPageSize, setTaskPageSize] = useState(10)
  const [newTaskName, setNewTaskName] = useState("")
  const [newTaskDurationValue, setNewTaskDurationValue] = useState("1")
  const [newTaskDurationUnit, setNewTaskDurationUnit] = useState("hours")
  const [editTask, setEditTask] = useState<{ officeId: number; taskId: number } | null>(null)
  const [editTaskName, setEditTaskName] = useState("")
  const [editTaskDurationValue, setEditTaskDurationValue] = useState("1")
  const [editTaskDurationUnit, setEditTaskDurationUnit] = useState("hours")

  const [officeToDelete, setOfficeToDelete] = useState<OfficeRow | null>(null)

  const [pendingPrivilegeChange, setPendingPrivilegeChange] = useState<
    { officeId: number; officeName: string; privilege: string; nextChecked: boolean } | null
  >(null)
  const [privilegeChangeSuccess, setPrivilegeChangeSuccess] = useState<string | null>(null)

  async function fetchOffices() {
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/offices`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to fetch offices")
      }

      const data = (await response.json()) as {
        offices: Array<{
          officeId: number
          name: string
          description: string
          email?: string
          head: string
          headDesignation?: string
          type: OfficeType
          status: OfficeStatus
          privileges?: string[]
          tasks?: Array<{ taskId: number; task: string; duration: string; status: OfficeTaskStatus }>
          createdAt?: string
        }>
      }

      const mappedRows: OfficeRow[] = (data.offices || []).map((o) => ({
        id: Number(o.officeId),
        name: String(o.name || ""),
        description: String(o.description || ""),
        email: String(o.email || ""),
        head: String(o.head || ""),
        headDesignation: String(o.headDesignation || ""),
        createdAt: o.createdAt ? new Date(o.createdAt).toLocaleString() : "",
        type: o.type === "viewing" ? "viewing" : "operating",
        status: o.status === "archived" ? "archived" : "active",
        privileges: Array.isArray(o.privileges) ? o.privileges.map(String) : [],
      }))

      const mappedTasks: Record<number, OfficeTask[]> = {}
      for (const o of data.offices || []) {
        mappedTasks[Number(o.officeId)] = Array.isArray(o.tasks)
          ? o.tasks.map((t) => ({
            id: Number(t.taskId),
            task: String(t.task || ""),
            duration: String(t.duration || ""),
            status: t.status === "archived" ? "archived" : "active",
          }))
          : []
      }

      setRows(mappedRows)
      setTasksByOfficeId(mappedTasks)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch offices")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOffices()
     
  }, [])

  const [form, setForm] = useState<OfficeFormModel>({
    name: "",
    description: "",
    head: "",
    headDesignation: "",
    type: "operating",
  })

  const [editForm, setEditForm] = useState<OfficeFormModel>({
    name: "",
    description: "",
    head: "",
    headDesignation: "",
    type: "operating",
  })

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false
      if (typeFilter !== "all" && r.type !== typeFilter) return false
      if (!q) return true
      return (
        String(r.id).includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.head.toLowerCase().includes(q) ||
        r.headDesignation.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q)
      )
    })
  }, [query, rows, statusFilter, typeFilter])

  const stats = useMemo(
    () => ({
      total: rows.length,
      active: rows.filter((r) => r.status === "active").length,
      operating: rows.filter((r) => r.type === "operating").length,
      viewing: rows.filter((r) => r.type === "viewing").length,
    }),
    [rows]
  )

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const visible = useMemo(
    () => filtered.slice(safePage * pageSize, safePage * pageSize + pageSize),
    [filtered, pageSize, safePage]
  )
  const hasActiveFilters = query.trim() !== "" || statusFilter !== "all" || typeFilter !== "all"

  const filteredIds = useMemo(() => filtered.map((r) => r.id), [filtered])
  const visibleIds = useMemo(() => visible.map((r) => r.id), [visible])
  const selection = useRowSelection(filteredIds)
  const headerCheck = selection.pageState(visibleIds)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)

  async function confirmBulkDelete() {
    const ids = selection.selectedIds
    if (ids.length === 0) return
    setBulkDeleting(true)
    try {
      const { deleted, failed } = await deleteManyByIds(`${API_URL}/offices`, ids)
      if (deleted.length > 0) toast.success(`${deleted.length} office${deleted.length === 1 ? "" : "s"} deleted.`)
      if (failed.length > 0) toast.error(`${failed.length} could not be deleted: ${failed[0].message}`)
      setBulkDeleteOpen(false)
      await fetchOffices()
    } finally {
      setBulkDeleting(false)
    }
  }

  function resetForm() {
    setForm({ name: "", description: "", head: "", headDesignation: "", type: "operating" })
  }

  function resetEditForm() {
    setEditForm({ name: "", description: "", head: "", headDesignation: "", type: "operating" })
  }

  useEffect(() => {
    if (!editOffice) return
    setEditForm({
      name: String(editOffice.name || ""),
      description: String(editOffice.description || ""),
      head: String(editOffice.head || ""),
      headDesignation: String(editOffice.headDesignation || ""),
      type: editOffice.type === "viewing" ? "viewing" : "operating",
    })
  }, [editOffice])

  async function submitOfficeEmail() {
    if (!emailOffice) return
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/offices/${emailOffice.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: emailValue.trim() }),
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || 'Failed to update office email')
      }

      await fetchOffices()
      setEmailOffice(null)
      setEmailValue("")
      toast.success("Office email updated successfully.")
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update office email')
      toast.error(e instanceof Error ? e.message : 'Failed to update office email')
    } finally {
      setLoading(false)
    }
  }

  function submitNewOffice(e: React.FormEvent) {
    e.preventDefault()

    const name = form.name.trim()
    const description = form.description.trim()
    const head = form.head.trim()
    const headDesignation = form.headDesignation.trim()

    if (!name || !description || !head) return

      ; (async () => {
        try {
          setLoading(true)
          setError(null)
          const token = localStorage.getItem('token')
          const response = await fetch(`${API_URL}/offices`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              name,
              description,
              head,
              headDesignation,
              type: form.type,
            }),
          })

          if (!response.ok) {
            const msg = await readApiError(response)
            throw new Error(msg || "Failed to create office")
          }

          await fetchOffices()
          setIsNewOfficeOpen(false)
          resetForm()
          toast.success("Office created successfully.")
        } catch (e2) {
          setError(e2 instanceof Error ? e2.message : "Failed to create office")
          toast.error(e2 instanceof Error ? e2.message : "Failed to create office")
        } finally {
          setLoading(false)
        }
      })()
  }

  function submitEditOffice(e: React.FormEvent) {
    e.preventDefault()
    if (!editOffice) return

    const name = editForm.name.trim()
    const description = editForm.description.trim()
    const head = editForm.head.trim()
    const headDesignation = editForm.headDesignation.trim()

    if (!name || !description || !head) return

      ; (async () => {
        try {
          setLoading(true)
          setError(null)
          const token = localStorage.getItem('token')
          const response = await fetch(`${API_URL}/offices/${editOffice.id}`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              name,
              description,
              head,
              headDesignation,
              type: editForm.type,
            }),
          })

          if (!response.ok) {
            const msg = await readApiError(response)
            throw new Error(msg || 'Failed to update office')
          }

          await fetchOffices()
          setEditOffice(null)
          resetEditForm()
          toast.success("Office updated successfully.")
        } catch (e2) {
          setError(e2 instanceof Error ? e2.message : 'Failed to update office')
          toast.error(e2 instanceof Error ? e2.message : 'Failed to update office')
        } finally {
          setLoading(false)
        }
      })()
  }

  function deleteOffice(row: OfficeRow) {
    setOfficeToDelete(row)
  }

  async function confirmDeleteOffice() {
    if (!officeToDelete) return
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/offices/${officeToDelete.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to delete office")
      }

      await fetchOffices()
      setOfficeToDelete(null)
      toast.success("Office deleted successfully.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete office")
      toast.error(e instanceof Error ? e.message : "Failed to delete office")
    } finally {
      setLoading(false)
    }
  }

  async function submitEditTask() {
    if (!editTask) return
    const task = editTaskName.trim()
    const duration = formatDurationValue(editTaskDurationValue, editTaskDurationUnit)
    if (!task || !duration) return

    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/offices/${editTask.officeId}/tasks/${editTask.taskId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ task, duration }),
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to update task")
      }

      await fetchOffices()
      setEditTask(null)
      setEditTaskName("")
      setEditTaskDurationValue("1")
      setEditTaskDurationUnit("hours")
      toast.success("Task updated successfully.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update task")
      toast.error(e instanceof Error ? e.message : "Failed to update task")
    } finally {
      setLoading(false)
    }
  }

  function toggleArchive(row: OfficeRow) {
    const nextStatus: OfficeStatus = row.status === "active" ? "archived" : "active"
      ; (async () => {
        try {
          setLoading(true)
          setError(null)
          const token = localStorage.getItem('token')
          const response = await fetch(`${API_URL}/offices/${row.id}`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ status: nextStatus }),
          })

          if (!response.ok) {
            const msg = await readApiError(response)
            throw new Error(msg || "Failed to update office")
          }

          await fetchOffices()
          toast.success("Office status updated successfully.")
        } catch (e) {
          setError(e instanceof Error ? e.message : "Failed to update office")
          toast.error(e instanceof Error ? e.message : "Failed to update office")
        } finally {
          setLoading(false)
        }
      })()
  }

  const isNewOfficeModalOpen = isNewOfficeOpen
  const isEditOfficeModalOpen = editOffice !== null
  const isPrivilegesModalOpen = isPrivilegesOpen !== null
  const isTasksModalOpen = tasksOffice !== null
  const isDeleteOfficeModalOpen = officeToDelete !== null

  const tasksForSelectedOffice = useMemo(() => {
    if (!tasksOffice) return []
    return tasksByOfficeId[tasksOffice.id] ?? []
  }, [tasksByOfficeId, tasksOffice])

  const filteredTasks = useMemo(() => {
    const q = taskQuery.trim().toLowerCase()
    if (!q) return tasksForSelectedOffice
    return tasksForSelectedOffice.filter((t) => {
      return String(t.id).includes(q) || t.task.toLowerCase().includes(q) || t.duration.toLowerCase().includes(q)
    })
  }, [taskQuery, tasksForSelectedOffice])

  const visibleTasks = useMemo(() => filteredTasks.slice(0, taskPageSize), [filteredTasks, taskPageSize])

  const allPrivilegeOptions = useMemo(() => {
    const set = new Set<string>()
    for (const p of privilegeOptions) set.add(p)
    for (const r of rows) {
      for (const p of r.privileges || []) {
        if (String(p) === "End User") continue
        if (String(p).trim().toLowerCase() === "hold document") continue
        set.add(String(p))
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [rows])

  async function setPrivilegeChecked(officeId: number, privilege: string, checked: boolean) {
    const office = rows.find((r) => r.id === officeId)
    if (!office) return false

    const set = new Set(office.privileges)
    if (checked) set.add(privilege)
    else set.delete(privilege)
    const nextPrivileges = Array.from(set)

    try {
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/offices/${officeId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ privileges: nextPrivileges }),
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || 'Failed to update office privileges')
      }

      setRows((prev) => prev.map((r) => (r.id === officeId ? { ...r, privileges: nextPrivileges } : r)))

      setIsPrivilegesOpen((prev) => {
        if (!prev) return prev
        if (prev.id !== officeId) return prev
        return { ...prev, privileges: nextPrivileges }
      })

      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update office privileges')
      return false
    }
  }

  function requestPrivilegeChange(office: OfficeRow, privilege: string, nextChecked: boolean) {
    setPendingPrivilegeChange({
      officeId: office.id,
      officeName: office.name,
      privilege,
      nextChecked,
    })
  }

  function cancelPrivilegeChange() {
    setPendingPrivilegeChange(null)
  }

  async function confirmPrivilegeChange() {
    if (!pendingPrivilegeChange) return
    const { officeId, officeName, privilege, nextChecked } = pendingPrivilegeChange
    setPendingPrivilegeChange(null)

    const ok = await setPrivilegeChecked(officeId, privilege, nextChecked)
    if (!ok) return

    setPrivilegeChangeSuccess(
      `${privilege} privilege has been ${nextChecked ? 'enabled' : 'disabled'} for ${officeName}.`
    )
  }

  function toggleTaskStatus(officeId: number, taskId: number) {
    const current = tasksByOfficeId[officeId] ?? []
    const task = current.find((t) => t.id === taskId)
    const nextStatus: OfficeTaskStatus = task?.status === "active" ? "archived" : "active"

    setTasksByOfficeId((prev) => {
      const list = prev[officeId] ?? []
      return {
        ...prev,
        [officeId]: list.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t)),
      }
    })

      ; (async () => {
        try {
          const token = localStorage.getItem('token')
          const res = await fetch(`${API_URL}/offices/${officeId}/tasks/${taskId}`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ status: nextStatus }),
          })
          if (!res.ok) throw new Error(await readApiError(res, 'The task status was not saved.'))
        } catch (e) {
          // Not saved: put the task back the way it was, so the screen matches the server.
          const previousStatus: OfficeTaskStatus = nextStatus === "active" ? "archived" : "active"
          setTasksByOfficeId((prev) => {
            const list = prev[officeId] ?? []
            return {
              ...prev,
              [officeId]: list.map((t) => (t.id === taskId ? { ...t, status: previousStatus } : t)),
            }
          })
          toast.error(`Task status not changed: ${e instanceof Error ? e.message : 'please try again.'}`)
        }
      })()
  }

  function submitNewTask(e: React.FormEvent) {
    e.preventDefault()
    if (!tasksOffice) return

    const task = newTaskName.trim()
    const duration = formatDurationValue(newTaskDurationValue, newTaskDurationUnit)
    if (!task || !duration) return

      ; (async () => {
        try {
          setLoading(true)
          setError(null)
          const token = localStorage.getItem('token')
          const response = await fetch(`${API_URL}/offices/${tasksOffice.id}/tasks`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ task, duration }),
          })

          if (!response.ok) {
            const msg = await readApiError(response)
            throw new Error(msg || "Failed to add task")
          }

          await fetchOffices()
          setNewTaskName("")
          setNewTaskDurationValue("1")
          setNewTaskDurationUnit("hours")
          toast.success("Task added successfully.")
        } catch (e2) {
          setError(e2 instanceof Error ? e2.message : "Failed to add task")
          toast.error(e2 instanceof Error ? e2.message : "Failed to add task")
        } finally {
          setLoading(false)
        }
      })()
  }

  const tabs: Array<{ key: OfficesTab; label: string; icon: ReactNode; description: string }> = [
    { key: "offices", label: "Offices", icon: <Building2 className="size-4" />, description: "Provincial operating and viewing office directory" },
    { key: "procurement-users", label: "Procurement Users", icon: <UserCog className="size-4" />, description: "Procurement office workflow accounts" },
    { key: "end-users", label: "End Users", icon: <Users className="size-4" />, description: "Department end-user accounts and privileges" },
    { key: "departments", label: "Department List", icon: <Landmark className="size-4" />, description: "Provincial department list & designations" },
    { key: "source-of-funds", label: "Source of Fund", icon: <Wallet className="size-4" />, description: "Source of fund categories and allocation codes" },
    { key: "tasks", label: "Tasks", icon: <ListChecks className="size-4" />, description: "Standard workflow tasks and duration limits" },
  ]
  const activeTabInfo = tabs.find((t) => t.key === tab) ?? tabs[0]

  const openTasks = (r: OfficeRow) => {
    setTasksOffice(r)
    setTaskQuery("")
    setTaskPageSize(10)
    setNewTaskName("")
    setNewTaskDurationValue("1")
    setNewTaskDurationUnit("hours")
  }

  const closeNewOffice = () => {
    setIsNewOfficeOpen(false)
    resetForm()
  }
  const closeEditOffice = () => {
    setEditOffice(null)
    resetEditForm()
  }
  const closeEmail = () => {
    setEmailOffice(null)
    setEmailValue("")
  }

  const enabledPrivilegeCount = (r: OfficeRow) => allPrivilegeOptions.filter((p) => r.privileges.includes(p)).length

  return (
    <div className="w-full space-y-5">
      {/* Page header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{activeTabInfo.description}</p>
        </div>

        {tab === "offices" ? (
          <button type="button" className={BTN_PRIMARY} onClick={() => setIsNewOfficeOpen(true)}>
            <Plus className="size-4" />
            New Office
          </button>
        ) : null}
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="-mb-px flex gap-1 overflow-x-auto" role="tablist" aria-label="Office management sections">
          {tabs.map((t) => {
            const selected = tab === t.key
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(t.key)}
                className={`inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition focus:outline-none ${
                  selected
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            )
          })}
        </nav>
      </div>

      {tab === "offices" ? (
        <>
          {/* Summary */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total offices" value={stats.total} icon={<Building2 className="size-5" />} tone="primary" />
            <StatCard label="Active" value={stats.active} icon={<CircleCheck className="size-5" />} tone="success" />
            <StatCard label="Operating offices" value={stats.operating} icon={<Building2 className="size-5" />} tone="warning" />
            <StatCard label="Viewing offices" value={stats.viewing} icon={<Eye className="size-5" />} tone="info" />
          </div>

          <div className="overflow-hidden rounded-lg border border-border/80 bg-card shadow-xs">
            {/* Toolbar */}
            <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <label className="sr-only" htmlFor="search">
                  Search offices
                </label>
                <input
                  id="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setPage(0)
                  }}
                  className={`${INPUT} pl-9`}
                  placeholder="Search by ID, name, head, or email..."
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as "all" | OfficeStatus)
                    setPage(0)
                  }}
                  className={`${INPUT} w-auto pr-8`}
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
                <select
                  aria-label="Filter by type"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value as "all" | OfficeType)
                    setPage(0)
                  }}
                  className={`${INPUT} w-auto pr-8`}
                >
                  <option value="all">All types</option>
                  <option value="operating">Operating</option>
                  <option value="viewing">Viewing</option>
                </select>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("")
                      setStatusFilter("all")
                      setTypeFilter("all")
                      setPage(0)
                    }}
                    className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-3.5" />
                    Clear
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => fetchOffices()}
                  disabled={loading}
                  title="Refresh"
                  aria-label="Refresh"
                  className="inline-flex size-9 items-center justify-center rounded-md border border-input bg-card text-muted-foreground shadow-xs transition hover:bg-muted hover:text-foreground disabled:opacity-60"
                >
                  <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            {error ? (
              <div className="flex items-center gap-2 border-b border-destructive/20 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
                <TriangleAlert className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{error}</span>
                <button
                  type="button"
                  onClick={() => fetchOffices()}
                  className="shrink-0 text-xs font-semibold underline underline-offset-2"
                >
                  Retry
                </button>
              </div>
            ) : null}

            <BulkActionBar
              count={selection.count}
              total={filtered.length}
              noun="office"
              onSelectAll={selection.selectAll}
              onClear={selection.clear}
              onDelete={() => setBulkDeleteOpen(true)}
              busy={bulkDeleting}
            />

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                <thead className="border-b border-border bg-muted/50">
                  <tr className="text-xs font-medium text-muted-foreground">
                    <th className="h-10 w-10 pl-4 pr-0">
                      <SelectCheckbox
                        label="Select all offices on this page"
                        checked={headerCheck.checked}
                        indeterminate={headerCheck.indeterminate}
                        disabled={visibleIds.length === 0}
                        onChange={() => selection.togglePage(visibleIds)}
                      />
                    </th>
                    <th className="h-10 px-4 font-medium">Office</th>
                    <th className="h-10 px-4 font-medium">Office Head</th>
                    <th className="h-10 px-4 font-medium">Email</th>
                    <th className="h-10 px-4 font-medium">Type</th>
                    <th className="h-10 px-4 font-medium">Status</th>
                    <th className="h-10 px-4 font-medium">Privileges</th>
                    <th className="h-10 px-4 font-medium">Created</th>
                    <th className="h-10 px-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading && rows.length === 0
                    ? Array.from({ length: 5 }).map((_, i) => (
                      <tr key={`sk-${i}`}>
                        {Array.from({ length: 9 }).map((__, j) => (
                          <td key={j} className="px-4 py-4">
                            <div className="h-3.5 w-full max-w-[140px] animate-pulse rounded bg-muted" />
                          </td>
                        ))}
                      </tr>
                    ))
                    : visible.map((r) => (
                      <tr
                        key={r.id}
                        className={`transition-colors hover:bg-muted/40 ${r.status === "archived" ? "opacity-70" : ""} ${selection.isSelected(r.id) ? "bg-primary/5" : ""}`}
                      >
                        <td className="w-10 py-3 pl-4 pr-0 align-middle">
                          <SelectCheckbox
                            label={`Select ${r.name}`}
                            checked={selection.isSelected(r.id)}
                            onChange={() => selection.toggle(r.id)}
                          />
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                              {r.name.slice(0, 2).toUpperCase() || "—"}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-medium text-foreground">{r.name}</span>
                                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                  #{r.id}
                                </span>
                              </div>
                              <div className="max-w-[280px] truncate text-xs text-muted-foreground" title={r.description}>
                                {r.description || "—"}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <div className="max-w-[220px] truncate font-medium text-foreground" title={r.head}>
                            {r.head || "—"}
                          </div>
                          <div className="max-w-[220px] truncate text-xs text-muted-foreground" title={r.headDesignation}>
                            {r.headDesignation || "No designation"}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          {r.email ? (
                            <span className="block max-w-[220px] truncate text-foreground/80" title={r.email}>
                              {r.email}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEmailOffice(r)
                                setEmailValue("")
                              }}
                              className="text-xs font-medium text-primary hover:underline"
                            >
                              + Add email
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <span
                            className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold ${typeBadgeClass[r.type]}`}
                          >
                            {typeLabel[r.type]}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <button
                            type="button"
                            onClick={() => setIsPrivilegesOpen(r)}
                            className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground shadow-xs transition hover:bg-muted"
                          >
                            <ShieldCheck className="size-3.5 text-primary" />
                            {enabledPrivilegeCount(r)} / {allPrivilegeOptions.length}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 align-middle text-xs text-muted-foreground">
                          {r.createdAt || "—"}
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <div className="flex items-center justify-end gap-0.5">
                            <IconAction label="Edit office" onClick={() => setEditOffice(r)}>
                              <Pencil className="size-4" />
                            </IconAction>
                            <IconAction
                              label="Update email"
                              onClick={() => {
                                setEmailOffice(r)
                                setEmailValue(r.email)
                              }}
                            >
                              <Mail className="size-4" />
                            </IconAction>
                            <IconAction label="View tasks" onClick={() => openTasks(r)}>
                              <ListChecks className="size-4" />
                            </IconAction>
                            <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
                            {r.status === "active" ? (
                              <IconAction label="Archive office" tone="danger" onClick={() => toggleArchive(r)}>
                                <Archive className="size-4" />
                              </IconAction>
                            ) : (
                              <IconAction label="Activate office" tone="success" onClick={() => toggleArchive(r)}>
                                <ArchiveRestore className="size-4" />
                              </IconAction>
                            )}
                            <IconAction label="Delete office" tone="danger" onClick={() => deleteOffice(r)}>
                              <Trash2 className="size-4" />
                            </IconAction>
                          </div>
                        </td>
                      </tr>
                    ))}

                  {!loading && visible.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-14">
                        <div className="flex flex-col items-center text-center">
                          <span className="inline-flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                            <Inbox className="size-5" />
                          </span>
                          <div className="mt-3 text-sm font-medium text-foreground">
                            {hasActiveFilters ? "No offices match your filters" : "No offices yet"}
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            {hasActiveFilters ? "Try a different search or clear the filters." : "Create the first office to get started."}
                          </div>
                          {!hasActiveFilters ? (
                            <button type="button" className={`${BTN_PRIMARY} mt-4`} onClick={() => setIsNewOfficeOpen(true)}>
                              <Plus className="size-4" />
                              New Office
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <div>
                {filtered.length === 0 ? (
                  "No offices"
                ) : (
                  <>
                    Showing <span className="font-medium text-foreground">{safePage * pageSize + 1}</span>–
                    <span className="font-medium text-foreground">{Math.min(filtered.length, (safePage + 1) * pageSize)}</span> of{" "}
                    <span className="font-medium text-foreground">{filtered.length}</span> offices
                  </>
                )}
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2" htmlFor="entries">
                  Rows per page
                  <select
                    id="entries"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value))
                      setPage(0)
                    }}
                    className="h-8 rounded-md border border-input bg-card px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {[10, 25, 50, 100].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPage(Math.max(0, safePage - 1))}
                    disabled={safePage === 0}
                    className="inline-flex size-8 items-center justify-center rounded-md border border-input bg-card text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <span className="min-w-16 text-center tabular-nums">
                    Page {safePage + 1} of {pageCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage(Math.min(pageCount - 1, safePage + 1))}
                    disabled={safePage >= pageCount - 1}
                    className="inline-flex size-8 items-center justify-center rounded-md border border-input bg-card text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Next page"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ---------- Modals ---------- */}

          {isNewOfficeModalOpen ? (
            <Modal
              title="New Office"
              subtitle="Add an office to the document tracking directory."
              icon={<Building2 className="size-4" />}
              size="lg"
              onClose={closeNewOffice}
            >
              <form onSubmit={submitNewOffice}>
                <OfficeFormFields idPrefix="office" model={form} onChange={(patch) => setForm((p) => ({ ...p, ...patch }))} />
                <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/40 px-5 py-3">
                  <button type="button" onClick={closeNewOffice} className={BTN_OUTLINE}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !form.name.trim() || !form.description.trim() || !form.head.trim()}
                    className={BTN_PRIMARY}
                  >
                    {loading ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                    Create Office
                  </button>
                </div>
              </form>
            </Modal>
          ) : null}

          {isEditOfficeModalOpen ? (
            <Modal
              title="Edit Office"
              subtitle={editOffice?.name}
              icon={<Pencil className="size-4" />}
              size="lg"
              onClose={closeEditOffice}
            >
              <form onSubmit={submitEditOffice}>
                <OfficeFormFields
                  idPrefix="editOffice"
                  model={editForm}
                  onChange={(patch) => setEditForm((p) => ({ ...p, ...patch }))}
                />
                <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/40 px-5 py-3">
                  <button type="button" onClick={closeEditOffice} className={BTN_OUTLINE}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !editForm.name.trim() || !editForm.description.trim() || !editForm.head.trim()}
                    className={BTN_PRIMARY}
                  >
                    {loading ? <LoaderCircle className="size-4 animate-spin" /> : null}
                    Save Changes
                  </button>
                </div>
              </form>
            </Modal>
          ) : null}

          {emailOffice ? (
            <Modal
              title="Update Office Email"
              subtitle={emailOffice.name}
              icon={<Mail className="size-4" />}
              onClose={closeEmail}
              footer={
                <>
                  <button type="button" onClick={closeEmail} className={BTN_OUTLINE}>
                    Cancel
                  </button>
                  <button type="button" disabled={loading} onClick={submitOfficeEmail} className={BTN_PRIMARY}>
                    {loading ? <LoaderCircle className="size-4 animate-spin" /> : null}
                    Save Email
                  </button>
                </>
              }
            >
              <div className="space-y-1.5 p-5">
                <label className={LABEL} htmlFor="officeEmail">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="officeEmail"
                    type="email"
                    autoFocus
                    value={emailValue}
                    onChange={(e) => setEmailValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") submitOfficeEmail()
                    }}
                    className={`${INPUT} pl-9`}
                    placeholder="office@bataan.gov.ph"
                  />
                </div>
                <p className="text-xs text-muted-foreground">Notifications for this office are sent to this address.</p>
              </div>
            </Modal>
          ) : null}

          <BulkDeleteModal
            open={bulkDeleteOpen}
            count={selection.count}
            noun="office"
            previewNames={rows.filter((r) => selection.isSelected(r.id)).map((r) => r.name)}
            warning="All end user and procurement user accounts in these offices will be deleted too. This action cannot be undone. Consider archiving offices instead."
            busy={bulkDeleting}
            onCancel={() => setBulkDeleteOpen(false)}
            onConfirm={confirmBulkDelete}
          />

          {isDeleteOfficeModalOpen ? (
            <Modal
              title="Delete Office"
              icon={<TriangleAlert className="size-4" />}
              tone="danger"
              size="sm"
              onClose={() => setOfficeToDelete(null)}
              footer={
                <>
                  <button type="button" onClick={() => setOfficeToDelete(null)} className={BTN_OUTLINE}>
                    Cancel
                  </button>
                  <button type="button" disabled={loading} onClick={confirmDeleteOffice} className={BTN_DANGER}>
                    <Trash2 className="size-4" />
                    Delete Office
                  </button>
                </>
              }
            >
              <div className="space-y-3 p-5 text-sm text-foreground/80">
                <p>
                  Are you sure you want to permanently delete{" "}
                  <span className="font-semibold text-foreground">"{officeToDelete?.name}"</span> (ID {officeToDelete?.id})?
                </p>
                <div className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  All end user and procurement user accounts in this office will be deleted too. This action cannot
                  be undone. Consider archiving the office instead.
                </div>
              </div>
            </Modal>
          ) : null}

          {isPrivilegesModalOpen && isPrivilegesOpen ? (
            <Modal
              title="Office Privileges"
              subtitle={`${isPrivilegesOpen.name} · ${enabledPrivilegeCount(isPrivilegesOpen)} of ${allPrivilegeOptions.length} enabled`}
              icon={<ShieldCheck className="size-4" />}
              size="lg"
              onClose={() => setIsPrivilegesOpen(null)}
              footer={
                <button type="button" onClick={() => setIsPrivilegesOpen(null)} className={BTN_OUTLINE}>
                  Done
                </button>
              }
            >
              <div className="p-5">
                <p className="mb-3 text-xs text-muted-foreground">
                  Toggle what procurement users in this office are allowed to do. Each change asks for confirmation.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {allPrivilegeOptions.map((p) => {
                    const checked = isPrivilegesOpen.privileges.includes(p)
                    return (
                      <button
                        key={p}
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        onClick={() => requestPrivilegeChange(isPrivilegesOpen, p, !checked)}
                        className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition ${
                          checked ? "border-success/30 bg-success/5" : "border-border hover:bg-muted/40"
                        }`}
                      >
                        <span className="truncate text-sm font-medium text-foreground">{p}</span>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            checked ? "bg-success" : "bg-input"
                          }`}
                        >
                          <span
                            className={`inline-block size-4 rounded-full bg-white shadow-sm transition-transform ${
                              checked ? "translate-x-4.5" : "translate-x-0.5"
                            }`}
                          />
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </Modal>
          ) : null}

          {pendingPrivilegeChange ? (
            <Modal
              title="Confirm Privilege Change"
              subtitle={pendingPrivilegeChange.officeName}
              icon={<ShieldCheck className="size-4" />}
              tone={pendingPrivilegeChange.nextChecked ? "success" : "danger"}
              size="sm"
              z="z-60"
              onClose={cancelPrivilegeChange}
              footer={
                <>
                  <button type="button" onClick={cancelPrivilegeChange} className={BTN_OUTLINE}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmPrivilegeChange}
                    className={pendingPrivilegeChange.nextChecked ? BTN_PRIMARY : BTN_DANGER}
                  >
                    {pendingPrivilegeChange.nextChecked ? "Enable" : "Disable"}
                  </button>
                </>
              }
            >
              <div className="space-y-1 p-5">
                <div className="text-sm font-semibold text-foreground">
                  {pendingPrivilegeChange.nextChecked ? "Enable" : "Disable"} "{pendingPrivilegeChange.privilege}"?
                </div>
                <p className="text-sm text-muted-foreground">
                  This will {pendingPrivilegeChange.nextChecked ? "allow" : "prevent"} procurement users in this office from using
                  this feature.
                </p>
              </div>
            </Modal>
          ) : null}

          {privilegeChangeSuccess ? (
            <Modal
              title="Privilege Updated"
              icon={<CircleCheck className="size-4" />}
              tone="success"
              size="sm"
              z="z-60"
              onClose={() => setPrivilegeChangeSuccess(null)}
              footer={
                <button type="button" autoFocus onClick={() => setPrivilegeChangeSuccess(null)} className={BTN_PRIMARY}>
                  OK
                </button>
              }
            >
              <p className="p-5 text-sm text-foreground/80">{privilegeChangeSuccess}</p>
            </Modal>
          ) : null}

          {isTasksModalOpen && tasksOffice ? (
            <Modal
              title="Office Tasks"
              subtitle={`${tasksOffice.name} · ${tasksForSelectedOffice.length} task${tasksForSelectedOffice.length === 1 ? "" : "s"}`}
              icon={<ListChecks className="size-4" />}
              size="xl"
              onClose={() => setTasksOffice(null)}
              footer={
                <button type="button" onClick={() => setTasksOffice(null)} className={BTN_OUTLINE}>
                  Close
                </button>
              }
            >
              <div className="space-y-4 p-5">
                {/* Add task */}
                <form onSubmit={submitNewTask} className="rounded-lg border border-border bg-muted/30 p-4">
                  <div className="mb-3 text-sm font-semibold text-foreground">Add New Task</div>
                  <div className="grid gap-3 md:grid-cols-[1fr_260px_auto] md:items-end">
                    <div className="space-y-1.5">
                      <label className={LABEL} htmlFor="newTask">
                        Task name <Required />
                      </label>
                      <input
                        id="newTask"
                        value={newTaskName}
                        onChange={(e) => setNewTaskName(e.target.value)}
                        placeholder="e.g. Process Document"
                        className={INPUT}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className={LABEL} htmlFor="newDurationValue">
                        Duration limit <Required />
                      </label>
                      <DurationFields
                        idPrefix="new"
                        value={newTaskDurationValue}
                        unit={newTaskDurationUnit}
                        onValueChange={setNewTaskDurationValue}
                        onUnitChange={setNewTaskDurationUnit}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading || !newTaskName.trim() || !newTaskDurationValue.trim() || Number(newTaskDurationValue) <= 0}
                      className={BTN_PRIMARY}
                    >
                      <Plus className="size-4" />
                      Add Task
                    </button>
                  </div>
                </form>

                {/* Task list */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <label className="sr-only" htmlFor="taskSearch">
                      Search tasks
                    </label>
                    <input
                      id="taskSearch"
                      value={taskQuery}
                      onChange={(e) => setTaskQuery(e.target.value)}
                      placeholder="Search tasks..."
                      className={`${INPUT} pl-9`}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground" htmlFor="taskEntries">
                    Show
                    <select
                      id="taskEntries"
                      value={taskPageSize}
                      onChange={(e) => setTaskPageSize(Number(e.target.value))}
                      className="h-8 rounded-md border border-input bg-card px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      {[10, 25, 50, 100].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                    of {filteredTasks.length}
                  </label>
                </div>

                <div className="overflow-hidden rounded-lg border border-border">
                  <table className="w-full table-fixed border-collapse text-left text-sm">
                    <thead className="border-b border-border bg-muted/50">
                      <tr className="text-xs text-muted-foreground">
                        <th className="h-10 w-20 px-4 font-medium">ID</th>
                        <th className="h-10 px-4 font-medium">Task</th>
                        <th className="h-10 w-40 px-4 font-medium">Duration</th>
                        <th className="h-10 w-28 px-4 font-medium">Status</th>
                        <th className="h-10 w-24 px-4 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {visibleTasks.map((t) => (
                        <tr key={t.id} className={`transition-colors hover:bg-muted/40 ${t.status === "archived" ? "opacity-70" : ""}`}>
                          <td className="px-4 py-3 align-middle font-mono text-xs text-muted-foreground">#{t.id}</td>
                          <td className="px-4 py-3 align-middle font-medium text-foreground wrap-break-word">{t.task}</td>
                          <td className="px-4 py-3 align-middle">
                            <span className="inline-flex items-center gap-1.5 text-foreground/80">
                              <Clock className="size-3.5 text-muted-foreground" />
                              {t.duration}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <StatusBadge status={t.status} />
                          </td>
                          <td className="px-4 py-3 align-middle">
                            <div className="flex items-center justify-end gap-0.5">
                              <IconAction
                                label="Edit task"
                                onClick={() => {
                                  const parsed = parseDurationParts(t.duration)
                                  setEditTask({ officeId: tasksOffice.id, taskId: t.id })
                                  setEditTaskName(t.task)
                                  setEditTaskDurationValue(parsed.value)
                                  setEditTaskDurationUnit(parsed.unit)
                                }}
                              >
                                <Pencil className="size-4" />
                              </IconAction>
                              {t.status === "active" ? (
                                <IconAction label="Archive task" tone="danger" onClick={() => toggleTaskStatus(tasksOffice.id, t.id)}>
                                  <Archive className="size-4" />
                                </IconAction>
                              ) : (
                                <IconAction label="Activate task" tone="success" onClick={() => toggleTaskStatus(tasksOffice.id, t.id)}>
                                  <ArchiveRestore className="size-4" />
                                </IconAction>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}

                      {visibleTasks.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center">
                            <div className="text-sm font-medium text-foreground">
                              {taskQuery.trim() ? "No tasks match your search" : "No tasks yet"}
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {taskQuery.trim() ? "Try a different keyword." : "Add the first task using the form above."}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>
            </Modal>
          ) : null}

          {isTasksModalOpen && editTask ? (
            <Modal
              title="Edit Task"
              subtitle={tasksOffice?.name}
              icon={<Pencil className="size-4" />}
              z="z-60"
              onClose={() => setEditTask(null)}
              footer={
                <>
                  <button type="button" onClick={() => setEditTask(null)} className={BTN_OUTLINE}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={loading || !editTaskName.trim() || !editTaskDurationValue.trim() || Number(editTaskDurationValue) <= 0}
                    onClick={submitEditTask}
                    className={BTN_PRIMARY}
                  >
                    {loading ? <LoaderCircle className="size-4 animate-spin" /> : null}
                    Save Changes
                  </button>
                </>
              }
            >
              <div className="space-y-4 p-5">
                <div className="space-y-1.5">
                  <label className={LABEL} htmlFor="editTaskName">
                    Task name <Required />
                  </label>
                  <input
                    id="editTaskName"
                    autoFocus
                    value={editTaskName}
                    onChange={(e) => setEditTaskName(e.target.value)}
                    className={INPUT}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL} htmlFor="editDurationValue">
                    Duration limit <Required />
                  </label>
                  <DurationFields
                    idPrefix="edit"
                    value={editTaskDurationValue}
                    unit={editTaskDurationUnit}
                    onValueChange={setEditTaskDurationValue}
                    onUnitChange={setEditTaskDurationUnit}
                  />
                </div>
              </div>
            </Modal>
          ) : null}
        </>
      ) : tab === "procurement-users" ? (
        <ProcurementUsersPage />
      ) : tab === "end-users" ? (
        <EndUsersPage />
      ) : tab === "departments" ? (
        <DepartmentsList />
      ) : tab === "source-of-funds" ? (
        <SourceOfFundsList />
      ) : (
        <OfficeTasksList />
      )}
    </div>
  )
}
