import { useEffect, useMemo, useState } from "react"
import { Pencil, Trash2 } from "lucide-react"
import { toast } from "../../lib/toast"
import { BulkActionBar, BulkDeleteModal, SelectCheckbox } from "../../components/admin/BulkSelect"
import { deleteManyByIds, useRowSelection } from "../../components/admin/bulkSelection"

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

type SourceOfFund = {
  id: number
  name: string
  acronym: string
  status: "active" | "archived"
  createdAt: string
}

/**
 * Acronym suggested from a fund name: first letter of each word, keeping
 * numbers/percentages and words already in capitals as they are.
 * "Special Education Fund" → "SEF", "5% LDRRM Fund" → "5% LDRRMF".
 */
function suggestAcronym(name: string): string {
  const out: string[] = []
  let letters = ""
  for (const word of name.trim().split(/\s+/).filter(Boolean)) {
    if (/\d/.test(word)) {
      if (letters) out.push(letters)
      letters = ""
      out.push(word)
    } else if (/^[A-Z]{2,}$/.test(word)) {
      letters += word
    } else if (/^[a-z]/i.test(word) && !/^(of|and|the|for|in)$/i.test(word)) {
      letters += word[0].toUpperCase()
    }
  }
  if (letters) out.push(letters)
  return out.join(" ")
}

/** "Special Education Fund (SEF)" */
function withAcronym(s: { name: string; acronym: string }): string {
  return s.acronym ? `${s.name} (${s.acronym})` : s.name
}

export default function SourceOfFundsList() {
  const [sources, setSources] = useState<SourceOfFund[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [pageSize, setPageSize] = useState(10)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)

  const [form, setForm] = useState({
    name: "",
    acronym: "",
  })
  // Keep suggesting the acronym from the name until the admin types one.
  const [acronymTouched, setAcronymTouched] = useState(false)

  const [deleteConfirm, setDeleteConfirm] = useState<SourceOfFund | null>(null)

  async function fetchSources() {
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/source-of-funds`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) {
        const msg = await response.text().catch(() => "")
        throw new Error(msg || "Failed to fetch source of funds")
      }

      const data = await response.json()
      const mapped: SourceOfFund[] = (data.sourceOfFunds || []).map((s: any) => ({
        id: Number(s.sourceOfFundId || s.id),
        name: String(s.name || ""),
        acronym: String(s.acronym || ""),
        status: s.status === "archived" ? "archived" : "active",
        createdAt: s.createdAt ? new Date(s.createdAt).toLocaleString() : "",
      }))
      setSources(mapped)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch source of funds")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSources()
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return sources
    return sources.filter((s) => s.name.toLowerCase().includes(q) || s.acronym.toLowerCase().includes(q))
  }, [query, sources])

  const visible = useMemo(() => filtered.slice(0, pageSize), [filtered, pageSize])

  const filteredIds = useMemo(() => filtered.map((s) => s.id), [filtered])
  const visibleIds = useMemo(() => visible.map((s) => s.id), [visible])
  const selection = useRowSelection(filteredIds)
  const headerCheck = selection.pageState(visibleIds)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)

  async function confirmBulkDelete() {
    const ids = selection.selectedIds
    if (ids.length === 0) return
    setBulkDeleting(true)
    try {
      const { deleted, failed } = await deleteManyByIds(`${API_URL}/source-of-funds`, ids)
      if (deleted.length > 0) toast.success(`${deleted.length} source${deleted.length === 1 ? "" : "s"} of fund deleted.`)
      if (failed.length > 0) toast.error(`${failed.length} could not be deleted: ${failed[0].message}`)
      setBulkDeleteOpen(false)
      await fetchSources()
    } finally {
      setBulkDeleting(false)
    }
  }

  function resetForm() {
    setForm({ name: "", acronym: "" })
    setAcronymTouched(false)
    setIsEditMode(false)
    setEditId(null)
  }

  function openNewModal() {
    resetForm()
    setIsModalOpen(true)
  }

  function openEditModal(source: SourceOfFund) {
    setForm({
      name: source.name,
      // No acronym saved yet: suggest one, so Edit → Save is enough.
      acronym: source.acronym || suggestAcronym(source.name),
    })
    setAcronymTouched(Boolean(source.acronym))
    setIsEditMode(true)
    setEditId(source.id)
    setIsModalOpen(true)
  }

  async function submitForm(e: React.FormEvent) {
    e.preventDefault()
    const name = form.name.trim()
    const acronym = form.acronym.trim().toUpperCase()

    if (!name) return

    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")

      if (isEditMode && editId) {
        const response = await fetch(`${API_URL}/source-of-funds/${editId}`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name, acronym }),
        })
        if (!response.ok) {
          const msg = await response.text().catch(() => "")
          throw new Error(msg || "Failed to update source of fund")
        }
      } else {
        const response = await fetch(`${API_URL}/source-of-funds`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name, acronym }),
        })
        if (!response.ok) {
          const msg = await response.text().catch(() => "")
          throw new Error(msg || "Failed to create source of fund")
        }
      }

      await fetchSources()
      toast.success(isEditMode ? "Source of fund updated successfully." : "Source of fund created successfully.")
      setIsModalOpen(false)
      resetForm()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save source of fund")
      toast.error(e instanceof Error ? e.message : "Failed to save source of fund")
    } finally {
      setLoading(false)
    }
  }

  async function toggleStatus(source: SourceOfFund) {
    const nextStatus = source.status === "active" ? "archived" : "active"
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/source-of-funds/${source.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: nextStatus }),
      })

      if (!response.ok) {
        const msg = await response.text().catch(() => "")
        throw new Error(msg || "Failed to update source of fund")
      }

      await fetchSources()
      toast.success("Source of fund status updated successfully.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update source of fund")
      toast.error(e instanceof Error ? e.message : "Failed to update source of fund")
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
      const response = await fetch(`${API_URL}/source-of-funds/${deleteConfirm.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) {
        const msg = await response.text().catch(() => "")
        throw new Error(msg || "Failed to delete source of fund")
      }

      await fetchSources()
      setDeleteConfirm(null)
      toast.success("Source of fund deleted successfully.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete source of fund")
      toast.error(e instanceof Error ? e.message : "Failed to delete source of fund")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-base font-semibold tracking-tight text-foreground">Source of Fund</div>
          <div className="text-sm text-muted-foreground">Manage source of funds</div>
        </div>

        <button
          type="button"
          className="inline-flex h-8 items-center justify-center rounded-md bg-info/10 px-3 text-sm font-semibold text-info transition hover:bg-info/15 focus:outline-none focus-visible:outline-none ring-1 ring-inset ring-info/25"
          onClick={openNewModal}
        >
          New Source of Fund
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <label className="text-sm text-muted-foreground" htmlFor="sofEntries">
              Show
            </label>
            <select
              id="sofEntries"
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
            <label className="sr-only" htmlFor="sofSearch">
              Search:
            </label>
            <input
              id="sofSearch"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-9 w-full min-w-56 rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
              placeholder="source of fund..."
            />
          </div>
        </div>

        <BulkActionBar
          count={selection.count}
          total={filtered.length}
          noun="source of fund"
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          onDelete={() => setBulkDeleteOpen(true)}
          busy={bulkDeleting}
        />

        <div className="overflow-auto">
          {error ? <div className="p-4 text-center text-sm text-destructive">Error: {error}</div> : null}
          {loading && sources.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted-foreground">Loading source of funds...</div>
          ) : null}
          <table className="data-table w-full min-w-[900px] text-center text-sm border-collapse [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-b-0 [&_tbody_tr]:transition-colors [&_th]:h-10 [&_th]:whitespace-nowrap">
            <thead className="bg-muted/60 text-muted-foreground">
              <tr>
                <th className="w-10 px-4 py-3 text-center">
                  <SelectCheckbox
                    label="Select all sources of fund on this page"
                    checked={headerCheck.checked}
                    indeterminate={headerCheck.indeterminate}
                    disabled={visibleIds.length === 0}
                    onChange={() => selection.togglePage(visibleIds)}
                  />
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">ID</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Source of Fund</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((s) => (
                <tr key={s.id} className={`hover:bg-muted/50 ${selection.isSelected(s.id) ? "bg-primary/5" : ""}`}>
                  <td className="w-10 px-4 py-3 align-middle text-center">
                    <SelectCheckbox
                      label={`Select ${s.name}`}
                      checked={selection.isSelected(s.id)}
                      onChange={() => selection.toggle(s.id)}
                    />
                  </td>
                  <td className="px-4 py-3 align-middle text-center font-medium text-foreground">{s.id}</td>
                  <td className="px-4 py-3 align-middle text-center font-medium text-foreground">
                    {s.name}
                    {s.acronym && <span className="ml-1 font-semibold text-primary">({s.acronym})</span>}
                  </td>
                  <td className="px-4 py-3 align-middle text-center">
                    <span
                      className={`inline-flex h-6 items-center rounded px-2 text-[11px] font-semibold ${
                        s.status === "active" ? "bg-success/10 text-success ring-1 ring-inset ring-success/25" : "bg-destructive text-white"
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-middle text-center">
                    <div className="flex flex-wrap items-center justify-center gap-1.5 min-w-[180px]">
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
                  <td className="px-4 py-10 text-center text-sm text-muted-foreground" colSpan={5}>
                    No source of funds found.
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
                  {isEditMode ? "Edit Source of Fund" : "New Source of Fund"}
                </div>
              </div>
            </div>

            <form onSubmit={submitForm} className="flex-1 space-y-4 overflow-auto p-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground/80" htmlFor="sofName">
                  Source of Fund <span className="text-destructive">*</span>
                </label>
                <input
                  id="sofName"
                  value={form.name}
                  onChange={(e) => {
                    const name = e.target.value
                    setForm((p) => ({ ...p, name, acronym: acronymTouched ? p.acronym : suggestAcronym(name) }))
                  }}
                  className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  placeholder="e.g., Special Education Fund"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground/80" htmlFor="sofAcronym">
                  Acronym
                </label>
                <input
                  id="sofAcronym"
                  value={form.acronym}
                  maxLength={20}
                  onChange={(e) => {
                    setAcronymTouched(true)
                    setForm((p) => ({ ...p, acronym: e.target.value.toUpperCase() }))
                  }}
                  className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm uppercase text-foreground focus:outline-none focus-visible:outline-none"
                  placeholder="e.g., SEF"
                />
                {form.name.trim() && (
                  <p className="text-[11px] text-muted-foreground">
                    Shown as <span className="font-semibold text-foreground">{withAcronym({ name: form.name.trim(), acronym: form.acronym.trim() })}</span>
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="submit"
                  disabled={loading || !form.name.trim()}
                  className="inline-flex h-9 items-center justify-center rounded bg-success/10 px-4 text-sm font-semibold text-success transition hover:bg-success/15 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:outline-none ring-1 ring-inset ring-success/25"
                >
                  {isEditMode ? "Save Changes" : "Create Source"}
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

      <BulkDeleteModal
        open={bulkDeleteOpen}
        count={selection.count}
        noun="source of fund"
        previewNames={sources.filter((s) => selection.isSelected(s.id)).map((s) => s.name)}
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
              <div className="text-sm font-semibold text-foreground">Delete Source of Fund</div>
            </div>
            <div className="px-4 py-4 text-sm text-foreground/80">
              Are you sure you want to delete source of fund <span className="font-semibold">"{deleteConfirm.name}"</span>? This action cannot be undone.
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
