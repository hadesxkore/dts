import { useEffect, useMemo, useState, type ReactNode } from "react"
import { Field, FormError, FormModal } from "../../components/admin/FormModal"
import { FORM_BTN_OUTLINE, FORM_BTN_PRIMARY, FORM_INPUT } from "../../components/admin/formStyles"
import {
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Inbox,
  Landmark,
  LoaderCircle,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TriangleAlert,
  Users,
  X,
} from "lucide-react"
import { toast } from "../../lib/toast"
import { BulkActionBar, BulkDeleteModal, SelectCheckbox } from "../../components/admin/BulkSelect"
import { deleteManyByIds, useRowSelection } from "../../components/admin/bulkSelection"
import { readApiError } from "../../lib/apiErrors"

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

type Department = {
  id: number
  name: string
  description: string
  email: string
  status: "active" | "archived"
  createdAt: string
}

type EndUserLite = {
  office: string
}

type OfficeLite = {
  officeId?: number
  name: string
  email?: string
}

export default function DepartmentsList() {
  const [departments, setDepartments] = useState<Department[]>([])
  const [endUsers, setEndUsers] = useState<EndUserLite[]>([])
  const [offices, setOffices] = useState<OfficeLite[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | Department["status"]>("all")
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(1)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)

  const [form, setForm] = useState({
    name: "",
    description: "",
    email: "",
  })

  const [deleteConfirm, setDeleteConfirm] = useState<Department | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  async function fetchDepartments() {
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/departments`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to fetch departments")
      }
      const data = await response.json()
      const mapped: Department[] = (data.departments || []).map((d: any) => ({
        id: Number(d.departmentId || d.id),
        name: String(d.name || ""),
        description: String(d.description || ""),
        email: String(d.email || ""),
        status: d.status === "archived" ? "archived" : "active",
        createdAt: d.createdAt ? new Date(d.createdAt).toLocaleString() : "",
      }))
      setDepartments(mapped)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch departments")
    } finally {
      setLoading(false)
    }
  }

  async function fetchOffices() {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/offices`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) return

      const data = (await response.json().catch(() => null)) as { offices?: any[] } | null
      const mapped: OfficeLite[] = Array.isArray(data?.offices)
        ? data.offices
            .filter((o: any) => o && typeof o.name === "string")
            .map((o: any) => ({
              officeId: Number(o.officeId),
              name: String(o.name || "").trim(),
              email: typeof o.email === "string" ? o.email : "",
            }))
        : []
      setOffices(mapped)
    } catch {
      // ignore
    }
  }

  async function fetchEndUsers() {
    try {
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/endusers`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) return

      const data = await response.json().catch(() => null)
      const mapped: EndUserLite[] = Array.isArray(data?.users)
        ? data.users
            .filter((u: any) => u && typeof u.office === "string")
            .map((u: any) => ({ office: String(u.office || "").trim() }))
        : []
      setEndUsers(mapped)
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    fetchDepartments()
    fetchEndUsers()
    fetchOffices()
  }, [])

  const endUsersCountByDepartment = useMemo(() => {
    const counts = new Map<string, number>()
    for (const u of endUsers) {
      const key = (u.office || "").trim().toLowerCase()
      if (!key) continue
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
  }, [endUsers])

  const officeEmailByDepartment = useMemo(() => {
    const map = new Map<string, string>()
    for (const o of offices) {
      const key = String(o?.name || "").trim().toLowerCase()
      if (!key) continue
      map.set(key, String(o?.email || "").trim())
    }
    return map
  }, [offices])

  // Department's own email; falls back to a same-named office's email (legacy storage).
  const emailFor = (d: Department) =>
    d.email || officeEmailByDepartment.get(d.name.trim().toLowerCase()) || ""

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const base = departments.filter((d) => {
      if (statusFilter !== "all" && d.status !== statusFilter) return false
      if (!q) return true
      return (
        d.name.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        emailFor(d).toLowerCase().includes(q) ||
        String(d.id).includes(q)
      )
    })

    return [...base].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, statusFilter, departments, officeEmailByDepartment])

  const hasActiveFilters = query.trim() !== "" || statusFilter !== "all"

  const stats = useMemo(
    () => ({
      total: departments.length,
      active: departments.filter((d) => d.status === "active").length,
      archived: departments.filter((d) => d.status === "archived").length,
      endUsers: endUsers.length,
    }),
    [departments, endUsers]
  )

  const totalPages = useMemo(() => Math.max(1, Math.ceil(filtered.length / pageSize)), [filtered.length, pageSize])

  useEffect(() => {
    setPage(1)
  }, [query, statusFilter, pageSize])

  useEffect(() => {
    setPage((p) => Math.min(Math.max(1, p), totalPages))
  }, [totalPages])

  const visible = useMemo(() => {
    const start = (page - 1) * pageSize
    return filtered.slice(start, start + pageSize)
  }, [filtered, page, pageSize])

  const filteredIds = useMemo(() => filtered.map((d) => d.id), [filtered])
  const visibleIds = useMemo(() => visible.map((d) => d.id), [visible])
  const selection = useRowSelection(filteredIds)
  const headerCheck = selection.pageState(visibleIds)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)

  async function confirmBulkDelete() {
    const ids = selection.selectedIds
    if (ids.length === 0) return
    setBulkDeleting(true)
    try {
      const { deleted, failed } = await deleteManyByIds(`${API_URL}/departments`, ids)
      if (deleted.length > 0) toast.success(`${deleted.length} department${deleted.length === 1 ? "" : "s"} deleted.`)
      if (failed.length > 0) toast.error(`${failed.length} could not be deleted: ${failed[0].message}`)
      setBulkDeleteOpen(false)
      await fetchDepartments()
    } finally {
      setBulkDeleting(false)
    }
  }

  function resetForm() {
    setForm({ name: "", description: "", email: "" })
    setFormError(null)
    setIsEditMode(false)
    setEditId(null)
  }

  function openNewModal() {
    resetForm()
    setIsModalOpen(true)
  }

  function openEditModal(dept: Department) {
    setForm({
      name: dept.name,
      description: dept.description,
      email: emailFor(dept),
    })
    setIsEditMode(true)
    setEditId(dept.id)
    setIsModalOpen(true)
  }

  async function submitForm(e: React.FormEvent) {
    e.preventDefault()
    const name = form.name.trim()
    const description = form.description.trim()
    const emailValue = form.email.trim()

    if (!name) return

    // Check for duplicate name (case-insensitive)
    const isDuplicate = departments.some(
      (d) =>
        d.name.toLowerCase() === name.toLowerCase() &&
        (!isEditMode || d.id !== editId)
    )

    if (isDuplicate) {
      setFormError("A department with this name already exists.")
      return
    }

    setFormError(null)

    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")

      if (isEditMode && editId) {
        const response = await fetch(`${API_URL}/departments/${editId}`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name, description, email: emailValue }),
        })
        if (!response.ok) {
          const msg = await readApiError(response)
          throw new Error(msg || "Failed to update department")
        }
      } else {
        const response = await fetch(`${API_URL}/departments`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name, description, email: emailValue }),
        })
        if (!response.ok) {
          const msg = await readApiError(response)
          throw new Error(msg || "Failed to create department")
        }
      }

      await fetchDepartments()

      toast.success(isEditMode ? "Department updated successfully." : "Department created successfully.")
      setIsModalOpen(false)
      resetForm()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save department")
      toast.error(e instanceof Error ? e.message : "Failed to save department")
    } finally {
      setLoading(false)
    }
  }

  async function toggleStatus(dept: Department) {
    const nextStatus = dept.status === "active" ? "archived" : "active"
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/departments/${dept.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: nextStatus }),
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to update department")
      }

      await fetchDepartments()
      toast.success("Department status updated successfully.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update department")
      toast.error(e instanceof Error ? e.message : "Failed to update department")
    } finally {
      setLoading(false)
    }
  }

  async function confirmDelete() {
    if (!deleteConfirm) return
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/departments/${deleteConfirm.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to delete department")
      }

      await fetchDepartments()
      setDeleteConfirm(null)
      toast.success("Department deleted successfully.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete department")
      toast.error(e instanceof Error ? e.message : "Failed to delete department")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Department List</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Provincial departments, their contact email and end users</p>
        </div>
        <button type="button" className={BTN_PRIMARY} onClick={openNewModal}>
          <Plus className="size-4" />
          New Department
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total departments" value={stats.total} icon={<Landmark className="size-5" />} tone="primary" />
        <StatCard label="Active" value={stats.active} icon={<CircleCheck className="size-5" />} tone="success" />
        <StatCard label="Archived" value={stats.archived} icon={<Archive className="size-5" />} tone="warning" />
        <StatCard label="End users" value={stats.endUsers} icon={<Users className="size-5" />} tone="info" />
      </div>

      <div className="overflow-hidden rounded-lg border border-border/80 bg-card shadow-xs">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <label className="sr-only" htmlFor="deptSearch">
              Search departments
            </label>
            <input
              id="deptSearch"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`${INPUT} pl-9`}
              placeholder="Search by name, description, or email..."
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | Department["status"])}
              className={`${INPUT} w-auto pr-8`}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("")
                  setStatusFilter("all")
                }}
                className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
                Clear
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                fetchDepartments()
                fetchEndUsers()
                fetchOffices()
              }}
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
            <button type="button" onClick={() => fetchDepartments()} className="shrink-0 text-xs font-semibold underline underline-offset-2">
              Retry
            </button>
          </div>
        ) : null}

        <BulkActionBar
          count={selection.count}
          total={filtered.length}
          noun="department"
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          onDelete={() => setBulkDeleteOpen(true)}
          busy={bulkDeleting}
        />

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead className="border-b border-border bg-muted/50">
              <tr className="text-xs font-medium text-muted-foreground">
                <th className="h-10 w-10 pl-4 pr-0">
                  <SelectCheckbox
                    label="Select all departments on this page"
                    checked={headerCheck.checked}
                    indeterminate={headerCheck.indeterminate}
                    disabled={visibleIds.length === 0}
                    onChange={() => selection.togglePage(visibleIds)}
                  />
                </th>
                <th className="h-10 px-4 font-medium">Department</th>
                <th className="h-10 px-4 font-medium">Email</th>
                <th className="h-10 px-4 font-medium">End Users</th>
                <th className="h-10 px-4 font-medium">Status</th>
                <th className="h-10 px-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && departments.length === 0
                ? Array.from({ length: 5 }).map((_, i) => (
                    <tr key={`sk-${i}`}>
                      {Array.from({ length: 6 }).map((__, j) => (
                        <td key={j} className="px-4 py-4">
                          <div className="h-3.5 w-full max-w-[140px] animate-pulse rounded bg-muted" />
                        </td>
                      ))}
                    </tr>
                  ))
                : visible.map((d) => {
                    const email = emailFor(d)
                    const userCount = endUsersCountByDepartment.get(d.name.trim().toLowerCase()) ?? 0
                    return (
                      <tr
                        key={d.id}
                        className={`transition-colors hover:bg-muted/40 ${d.status === "archived" ? "opacity-70" : ""} ${
                          selection.isSelected(d.id) ? "bg-primary/5" : ""
                        }`}
                      >
                        <td className="w-10 py-3 pl-4 pr-0 align-middle">
                          <SelectCheckbox
                            label={`Select ${d.name}`}
                            checked={selection.isSelected(d.id)}
                            onChange={() => selection.toggle(d.id)}
                          />
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                              {d.name.slice(0, 2).toUpperCase() || "—"}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-medium text-foreground" title={d.name}>
                                {d.name}
                              </div>
                              <div className="max-w-[360px] truncate text-xs text-muted-foreground" title={d.description}>
                                {d.description || <span className="italic">No description</span>}
                                <span className="text-muted-foreground/60"> · ID {d.id}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          {email ? (
                            <span className="inline-flex max-w-[240px] items-center gap-1.5 text-foreground/80" title={email}>
                              <Mail className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate">{email}</span>
                            </span>
                          ) : (
                            <span className="text-xs italic text-muted-foreground">Not set</span>
                          )}
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium tabular-nums text-foreground/80">
                            <Users className="size-3.5 text-muted-foreground" />
                            {userCount}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                              d.status === "active"
                                ? "bg-success/10 text-success ring-1 ring-inset ring-success/25"
                                : "bg-muted text-muted-foreground ring-1 ring-inset ring-border"
                            }`}
                          >
                            <span className={`size-1.5 rounded-full ${d.status === "active" ? "bg-success" : "bg-muted-foreground/60"}`} />
                            {d.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <div className="flex items-center justify-end gap-0.5">
                            <IconAction label="Edit department" onClick={() => openEditModal(d)}>
                              <Pencil className="size-4" />
                            </IconAction>
                            {d.status === "active" ? (
                              <IconAction label="Archive department" tone="danger" onClick={() => toggleStatus(d)}>
                                <Archive className="size-4" />
                              </IconAction>
                            ) : (
                              <IconAction label="Activate department" tone="success" onClick={() => toggleStatus(d)}>
                                <ArchiveRestore className="size-4" />
                              </IconAction>
                            )}
                            <IconAction label="Delete department" tone="danger" onClick={() => setDeleteConfirm(d)}>
                              <Trash2 className="size-4" />
                            </IconAction>
                          </div>
                        </td>
                      </tr>
                    )
                  })}

              {!loading && visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-14">
                    <div className="flex flex-col items-center text-center">
                      <span className="inline-flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <Inbox className="size-5" />
                      </span>
                      <div className="mt-3 text-sm font-medium text-foreground">
                        {hasActiveFilters ? "No departments match your filters" : "No departments yet"}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {hasActiveFilters ? "Try a different search or clear the filters." : "Create the first department to get started."}
                      </div>
                      {!hasActiveFilters ? (
                        <button type="button" className={`${BTN_PRIMARY} mt-4`} onClick={openNewModal}>
                          <Plus className="size-4" />
                          New Department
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
              "No departments"
            ) : (
              <>
                Showing <span className="font-medium text-foreground">{(page - 1) * pageSize + 1}</span>–
                <span className="font-medium text-foreground">{Math.min(filtered.length, page * pageSize)}</span> of{" "}
                <span className="font-medium text-foreground">{filtered.length}</span> departments
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2" htmlFor="deptEntries">
              Rows per page
              <select
                id="deptEntries"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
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
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                aria-label="Previous page"
                className="inline-flex size-8 items-center justify-center rounded-md border border-input bg-card text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="px-2 tabular-nums">
                Page <span className="font-medium text-foreground">{page}</span> of{" "}
                <span className="font-medium text-foreground">{totalPages}</span>
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                aria-label="Next page"
                className="inline-flex size-8 items-center justify-center rounded-md border border-input bg-card text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen ? (
        <FormModal
          title={isEditMode ? "Edit Department" : "New Department"}
          subtitle={isEditMode ? form.name || undefined : "Add a provincial department to the directory."}
          icon={<Landmark className="size-5" />}
          onClose={() => {
            setIsModalOpen(false)
            resetForm()
          }}
          onSubmit={submitForm}
          footer={
            <>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false)
                  resetForm()
                }}
                className={FORM_BTN_OUTLINE}
              >
                Cancel
              </button>
              <button type="submit" disabled={loading || !form.name.trim()} className={FORM_BTN_PRIMARY}>
                {loading ? <LoaderCircle className="size-4 animate-spin" /> : isEditMode ? null : <Plus className="size-4" />}
                {isEditMode ? "Save Changes" : "Create Department"}
              </button>
            </>
          }
        >
          <FormError message={formError} />

          <Field label="Department Name" htmlFor="deptName" required>
            <input
              id="deptName"
              autoFocus
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className={FORM_INPUT}
              placeholder="e.g., Human Resources"
            />
          </Field>

          <Field label="Description" htmlFor="deptDesc" hint="Optional — a short note on what this department handles.">
            <textarea
              id="deptDesc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className={`${FORM_INPUT} h-auto resize-none py-2`}
              placeholder="e.g., HR-related requests"
            />
          </Field>

          <Field label="Email" htmlFor="deptEmail" hint="Optional — used for department notifications.">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                id="deptEmail"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className={`${FORM_INPUT} pl-9`}
                placeholder="department@bataan.gov.ph"
              />
            </div>
          </Field>
        </FormModal>
      ) : null}

      <BulkDeleteModal
        open={bulkDeleteOpen}
        count={selection.count}
        noun="department"
        previewNames={departments.filter((d) => selection.isSelected(d.id)).map((d) => d.name)}
        warning="All user accounts in these departments will be deleted too. This action cannot be undone."
        busy={bulkDeleting}
        onCancel={() => setBulkDeleteOpen(false)}
        onConfirm={confirmBulkDelete}
      />

      {/* Delete Confirmation Modal */}
      {deleteConfirm ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) {
              setDeleteConfirm(null)
            }
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="text-sm font-semibold text-foreground">Delete Department</div>
            </div>
            <div className="px-4 py-4 text-sm text-foreground/80">
              Are you sure you want to delete department <span className="font-semibold">"{deleteConfirm.name}"</span>? All user accounts in this department will be deleted too. This action cannot be undone.
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/50 px-4 py-3">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-semibold text-foreground transition hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={loading}
                className="inline-flex h-9 items-center justify-center rounded bg-destructive px-4 text-sm font-semibold text-white transition hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:outline-none"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/* ---------- Styles & helpers (match the Offices tab) ---------- */

const INPUT =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground shadow-xs transition placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
const BTN_PRIMARY =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"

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
