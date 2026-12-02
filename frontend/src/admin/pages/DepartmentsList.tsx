import { useEffect, useMemo, useState } from "react"
import { Field, FormError, FormModal } from "../../components/admin/FormModal"
import { FORM_BTN_OUTLINE, FORM_BTN_PRIMARY, FORM_INPUT } from "../../components/admin/formStyles"
import { Landmark, LoaderCircle, Mail, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "../../lib/toast"
import { BulkActionBar, BulkDeleteModal, SelectCheckbox } from "../../components/admin/BulkSelect"
import { deleteManyByIds, useRowSelection } from "../../components/admin/bulkSelection"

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
        const msg = await response.text().catch(() => "")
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
    const base = !q
      ? departments
      : departments.filter((d) => d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q))

    return [...base].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
  }, [query, departments])

  const totalPages = useMemo(() => Math.max(1, Math.ceil(filtered.length / pageSize)), [filtered.length, pageSize])

  useEffect(() => {
    setPage(1)
  }, [query, pageSize])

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
          const msg = await response.text().catch(() => "")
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
          const msg = await response.text().catch(() => "")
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
        const msg = await response.text().catch(() => "")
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
        const msg = await response.text().catch(() => "")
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
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-base font-semibold tracking-tight text-foreground">Department List</div>
          <div className="text-sm text-muted-foreground">Manage departments</div>
        </div>

        <button
          type="button"
          className="inline-flex h-8 items-center justify-center rounded-md bg-info/10 px-3 text-sm font-semibold text-info transition hover:bg-info/15 focus:outline-none focus-visible:outline-none ring-1 ring-inset ring-info/25"
          onClick={openNewModal}
        >
          New Department
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <label className="text-sm text-muted-foreground" htmlFor="deptEntries">
              Show
            </label>
            <select
              id="deptEntries"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="h-9 rounded-md border border-border bg-card px-2 text-sm text-foreground focus:outline-none focus-visible:outline-none"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="text-sm text-muted-foreground">entries</span>
          </div>

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="deptSearch">
              Search:
            </label>
            <input
              id="deptSearch"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-9 w-full min-w-56 rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
              placeholder="name, description..."
            />
          </div>
        </div>

        <BulkActionBar
          count={selection.count}
          total={filtered.length}
          noun="department"
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          onDelete={() => setBulkDeleteOpen(true)}
          busy={bulkDeleting}
        />

        <div className="overflow-auto">
          {error ? <div className="p-4 text-center text-sm text-destructive">Error: {error}</div> : null}
          {loading && departments.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted-foreground">Loading departments...</div>
          ) : null}
          <table className="data-table w-full min-w-[1000px] text-center text-sm border-collapse [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-b-0 [&_tbody_tr]:transition-colors [&_th]:h-10 [&_th]:whitespace-nowrap">
            <thead className="bg-muted/60 text-muted-foreground">
              <tr>
                <th className="w-10 px-4 py-3 text-center">
                  <SelectCheckbox
                    label="Select all departments on this page"
                    checked={headerCheck.checked}
                    indeterminate={headerCheck.indeterminate}
                    disabled={visibleIds.length === 0}
                    onChange={() => selection.togglePage(visibleIds)}
                  />
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">ID</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Department Name</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Department Description</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Email</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">End Users</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((d) => (
                <tr key={d.id} className={`hover:bg-muted/50 ${selection.isSelected(d.id) ? "bg-primary/5" : ""}`}>
                  <td className="w-10 px-4 py-3 align-middle text-center">
                    <SelectCheckbox
                      label={`Select ${d.name}`}
                      checked={selection.isSelected(d.id)}
                      onChange={() => selection.toggle(d.id)}
                    />
                  </td>
                  <td className="px-4 py-3 align-middle text-center font-medium text-foreground">{d.id}</td>
                  <td className="px-4 py-3 align-middle text-center font-medium text-foreground">{d.name}</td>
                  <td className="px-4 py-3 align-middle text-center text-foreground/80">{d.description}</td>
                  <td className="px-4 py-3 align-middle text-center text-foreground/80">
                    {emailFor(d)}
                  </td>
                  <td className="px-4 py-3 align-middle text-center font-medium text-foreground">
                    {endUsersCountByDepartment.get(d.name.trim().toLowerCase()) ?? 0}
                  </td>
                  <td className="px-4 py-3 align-middle text-center">
                    <span
                      className={`inline-flex h-6 items-center rounded px-2 text-[11px] font-semibold ${
                        d.status === "active" ? "bg-success/10 text-success ring-1 ring-inset ring-success/25" : "bg-destructive text-white"
                      }`}
                    >
                      {d.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-middle text-center">
                    <div className="flex flex-wrap items-center justify-center gap-1.5 min-w-[200px]">
                      <button
                        type="button"
                        onClick={() => openEditModal(d)}
                        className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:pointer-events-none"
                      >
                        <Pencil className="size-3 mr-1" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStatus(d)}
                        className={`inline-flex h-7 items-center justify-center rounded px-3 text-[11px] font-semibold text-white transition focus:outline-none focus-visible:outline-none ${
                          d.status === "active"
                            ? "bg-destructive hover:bg-destructive/90"
                            : "bg-success hover:bg-success/90"
                        }`}
                      >
                        {d.status === "active" ? "Archive" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm(d)}
                        className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors border-destructive/25 text-destructive hover:bg-destructive/10 disabled:pointer-events-none"
                      >
                        <Trash2 className="size-3 mr-1" />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {visible.length === 0 ? (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-muted-foreground" colSpan={8}>
                    No departments found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-muted-foreground">
          {filtered.length === 0
            ? "Showing 0 to 0 of 0 entries"
            : (() => {
                const start = (page - 1) * pageSize + 1
                const end = Math.min(page * pageSize, filtered.length)
                return `Showing ${start} to ${end} of ${filtered.length} entries`
              })()}
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground shadow-sm transition hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:outline-none"
          >
            Prev
          </button>
          <div className="text-sm text-foreground/80">
            Page <span className="font-semibold text-foreground">{page}</span> of{" "}
            <span className="font-semibold text-foreground">{totalPages}</span>
          </div>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground shadow-sm transition hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:outline-none"
          >
            Next
          </button>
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
              Are you sure you want to delete department <span className="font-semibold">"{deleteConfirm.name}"</span>? This action cannot be undone.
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
