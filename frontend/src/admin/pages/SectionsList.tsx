import { useEffect, useMemo, useState } from "react"
import { Pencil, Trash2 } from "lucide-react"
import { toast } from "../../lib/toast"
import { readApiError } from "../../lib/apiErrors"

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

type Section = {
  id: number
  name: string
  code: string
  description: string
  status: "active" | "archived"
  createdAt: string
}

export default function SectionsList() {
  const [sections, setSections] = useState<Section[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [pageSize, setPageSize] = useState(10)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)

  const [form, setForm] = useState({
    name: "",
    code: "",
    description: "",
  })

  const [deleteConfirm, setDeleteConfirm] = useState<Section | null>(null)

  async function fetchSections() {
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/sections`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to fetch sections")
      }

      const data = await response.json()
      const mapped: Section[] = (data.sections || []).map((s: any) => ({
        id: Number(s.sectionId || s.id),
        name: String(s.name || ""),
        code: String(s.code || ""),
        description: String(s.description || ""),
        status: s.status === "archived" ? "archived" : "active",
        createdAt: s.createdAt ? new Date(s.createdAt).toLocaleString() : "",
      }))
      setSections(mapped)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch sections")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSections()
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return sections
    return sections.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
    )
  }, [query, sections])

  const visible = useMemo(() => filtered.slice(0, pageSize), [filtered, pageSize])

  function resetForm() {
    setForm({ name: "", code: "", description: "" })
    setIsEditMode(false)
    setEditId(null)
  }

  function openNewModal() {
    resetForm()
    setIsModalOpen(true)
  }

  function openEditModal(section: Section) {
    setForm({
      name: section.name,
      code: section.code,
      description: section.description,
    })
    setIsEditMode(true)
    setEditId(section.id)
    setIsModalOpen(true)
  }

  async function submitForm(e: React.FormEvent) {
    e.preventDefault()
    const name = form.name.trim()
    const code = form.code.trim()
    const description = form.description.trim()

    if (!name || !code) return

    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")

      if (isEditMode && editId) {
        const response = await fetch(`${API_URL}/sections/${editId}`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name, code, description }),
        })
        if (!response.ok) {
          const msg = await readApiError(response)
          throw new Error(msg || "Failed to update section")
        }
      } else {
        const response = await fetch(`${API_URL}/sections`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name, code, description }),
        })
        if (!response.ok) {
          const msg = await readApiError(response)
          throw new Error(msg || "Failed to create section")
        }
      }

      await fetchSections()
      toast.success(isEditMode ? "Section updated successfully." : "Section created successfully.")
      setIsModalOpen(false)
      resetForm()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save section")
      toast.error(e instanceof Error ? e.message : "Failed to save section")
    } finally {
      setLoading(false)
    }
  }

  async function toggleStatus(section: Section) {
    const nextStatus = section.status === "active" ? "archived" : "active"
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/sections/${section.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: nextStatus }),
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to update section")
      }

      await fetchSections()
      toast.success("Section status updated successfully.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update section")
      toast.error(e instanceof Error ? e.message : "Failed to update section")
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
      const response = await fetch(`${API_URL}/sections/${deleteConfirm.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to delete section")
      }

      await fetchSections()
      setDeleteConfirm(null)
      toast.success("Section deleted successfully.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete section")
      toast.error(e instanceof Error ? e.message : "Failed to delete section")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-base font-semibold tracking-tight text-foreground">Sections</div>
          <div className="text-sm text-muted-foreground">Manage sections</div>
        </div>

        <button
          type="button"
          className="inline-flex h-8 items-center justify-center rounded-md bg-info/10 px-3 text-sm font-semibold text-info transition hover:bg-info/15 focus:outline-none focus-visible:outline-none ring-1 ring-inset ring-info/25"
          onClick={openNewModal}
        >
          New Section
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <label className="text-sm text-muted-foreground" htmlFor="sectionEntries">
            Show
          </label>
          <select
            id="sectionEntries"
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
          <label className="sr-only" htmlFor="sectionSearch">
            Search:
          </label>
          <input
            id="sectionSearch"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 w-full min-w-56 rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
            placeholder="name, code, description..."
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="overflow-auto">
          {error ? <div className="p-4 text-center text-sm text-destructive">Error: {error}</div> : null}
          {loading && sections.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted-foreground">Loading sections...</div>
          ) : null}
          <table className="data-table w-full min-w-[900px] text-left text-sm border-collapse [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-b-0 [&_tbody_tr]:transition-colors [&_th]:h-10 [&_th]:whitespace-nowrap">
            <thead className="bg-muted/60 text-muted-foreground [&_th]:text-center">
              <tr className="border-b">
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">ID</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Code</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Section Name</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Description</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-3 text-xs font-medium text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((s) => (
                <tr key={s.id} className="hover:bg-muted/50">
                  <td className="px-4 py-3 align-top text-center font-medium text-foreground">{s.id}</td>
                  <td className="px-4 py-3 align-top text-foreground/80 font-mono">{s.code}</td>
                  <td className="px-4 py-3 align-top font-medium text-foreground">{s.name}</td>
                  <td className="px-4 py-3 align-top text-foreground/80">{s.description}</td>
                  <td className="px-4 py-3 align-top text-center">
                    <span
                      className={`inline-flex h-6 items-center rounded px-2 text-[11px] font-semibold ${
                        s.status === "active" ? "bg-success/10 text-success ring-1 ring-inset ring-success/25" : "bg-destructive text-white"
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:pointer-events-none"
                      >
                        <Pencil className="size-3 mr-1" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStatus(s)}
                        className={`inline-flex h-7 items-center justify-center rounded px-3 text-[11px] font-semibold text-white transition focus:outline-none focus-visible:outline-none ${
                          s.status === "active"
                            ? "bg-destructive hover:bg-destructive/90"
                            : "bg-success hover:bg-success/90"
                        }`}
                      >
                        {s.status === "active" ? "Archive" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm(s)}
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
                  <td className="px-4 py-10 text-center text-sm text-muted-foreground" colSpan={6}>
                    No sections found.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) {
              setIsModalOpen(false)
              resetForm()
            }
          }}
        >
          <div className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-foreground">
                  {isEditMode ? "Edit Section" : "New Section"}
                </div>
              </div>
            </div>

            <form onSubmit={submitForm} className="flex-1 space-y-4 overflow-auto p-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground/80" htmlFor="sectionCode">
                  Section Code <span className="text-destructive">*</span>
                </label>
                <input
                  id="sectionCode"
                  value={form.code}
                  onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                  className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  placeholder="e.g., SEC-001"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground/80" htmlFor="sectionName">
                  Section Name <span className="text-destructive">*</span>
                </label>
                <input
                  id="sectionName"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  placeholder="e.g., Administrative Section"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground/80" htmlFor="sectionDesc">
                  Description
                </label>
                <input
                  id="sectionDesc"
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  placeholder="Optional description"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="submit"
                  disabled={loading || !form.name.trim() || !form.code.trim()}
                  className="inline-flex h-9 items-center justify-center rounded bg-success/10 px-4 text-sm font-semibold text-success transition hover:bg-success/15 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:outline-none ring-1 ring-inset ring-success/25"
                >
                  {isEditMode ? "Save Changes" : "Create Section"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false)
                    resetForm()
                  }}
                  className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-semibold text-foreground transition hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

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
              <div className="text-sm font-semibold text-foreground">Delete Section</div>
            </div>
            <div className="px-4 py-4 text-sm text-foreground/80">
              Are you sure you want to delete section <span className="font-semibold">"{deleteConfirm.name}"</span> (Code: {deleteConfirm.code})? This action cannot be undone.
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
