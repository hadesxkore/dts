import { useEffect, useMemo, useState } from "react"
import { Pencil, Trash2, Clock, Plus, Search, CheckCircle2, ListChecks, LoaderCircle, X } from "lucide-react"
import { DurationInput, Field, FormModal } from "../../components/admin/FormModal"
import { FORM_BTN_OUTLINE, FORM_BTN_PRIMARY, FORM_INPUT } from "../../components/admin/formStyles"
import { toast } from "../../lib/toast"
import { BulkActionBar, BulkDeleteModal, SelectCheckbox } from "../../components/admin/BulkSelect"
import { deleteManyByIds, useRowSelection } from "../../components/admin/bulkSelection"
import { readApiError } from "../../lib/apiErrors"

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

export const DEFAULT_TRANSFER_TASKS = [
  "For PR number",
  "For OBR signing",
  "For PR / OBR signing",
  "For PR signing / approval",
  "For canvassing / resolution signing",
  "For PO number",
  "For PO signing",
  "For supplier (signing) / inspection & delivery / voucher preparation / signing of end user",
  "For voucher signing",
  "For check preparation",
  "For signing of checks & voucher",
  "For counter signing of checks",
  "For check advice",
  "For releasing of checks",
]

type TaskStatus = "active" | "archived"

type TaskItem = {
  id: number
  task: string
  duration: string
  status: TaskStatus
  createdAt?: string
}

function parseDurationParts(durationStr: string): { value: string; unit: string } {
  const s = String(durationStr || "").trim().toLowerCase()
  if (!s) return { value: "1", unit: "hours" }
  const match = s.match(
    /^(\d+(?:\.\d+)?)\s*(day|days|hour|hours|hr|hrs|min|mins|minute|minutes|sec|secs|second|seconds)?$/
  )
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

export default function OfficeTasksList() {
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Filters & Pagination
  const [query, setQuery] = useState("")
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("all")
  const [pageSize, setPageSize] = useState(10)
  const [currentPage, setCurrentPage] = useState(1)

  // Modals
  const [isNewModalOpen, setIsNewModalOpen] = useState(false)
  const [editTaskItem, setEditTaskItem] = useState<TaskItem | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<TaskItem | null>(null)

  // Form State for Add
  const [newTaskName, setNewTaskName] = useState("")
  const [newTaskDurationValue, setNewTaskDurationValue] = useState("1")
  const [newTaskDurationUnit, setNewTaskDurationUnit] = useState("hours")

  // Form State for Edit
  const [editTaskName, setEditTaskName] = useState("")
  const [editTaskDurationValue, setEditTaskDurationValue] = useState("1")
  const [editTaskDurationUnit, setEditTaskDurationUnit] = useState("hours")

  async function fetchTasks() {
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/tasks`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to fetch tasks")
      }

      const data = await response.json()
      const taskList: TaskItem[] = (data.tasks || []).map((t: any) => ({
        id: Number(t.taskId || t.id),
        task: String(t.task || ""),
        duration: String(t.duration || "1 hour"),
        status: t.status === "archived" ? "archived" : "active",
        createdAt: t.createdAt,
      }))

      setTasks(taskList)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch tasks")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchTasks()
  }, [])

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tasks.filter((item) => {
      // Status filter
      if (selectedStatusFilter !== "all" && item.status !== selectedStatusFilter) {
        return false
      }
      // Search query
      if (q) {
        const matchTask = item.task.toLowerCase().includes(q)
        const matchDuration = item.duration.toLowerCase().includes(q)
        const matchId = String(item.id).includes(q)
        if (!matchTask && !matchDuration && !matchId) return false
      }
      return true
    })
  }, [tasks, query, selectedStatusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / pageSize))

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1)
    }
  }, [totalPages, currentPage])

  const visibleTasks = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredTasks.slice(start, start + pageSize)
  }, [filteredTasks, currentPage, pageSize])

  const filteredIds = useMemo(() => filteredTasks.map((t) => t.id), [filteredTasks])
  const visibleIds = useMemo(() => visibleTasks.map((t) => t.id), [visibleTasks])
  const selection = useRowSelection(filteredIds)
  const headerCheck = selection.pageState(visibleIds)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)

  async function confirmBulkDelete() {
    const ids = selection.selectedIds
    if (ids.length === 0) return
    setBulkDeleting(true)
    try {
      const { deleted, failed } = await deleteManyByIds(`${API_URL}/tasks`, ids)
      if (deleted.length > 0) toast.success(`${deleted.length} task${deleted.length === 1 ? "" : "s"} deleted.`)
      if (failed.length > 0) toast.error(`${failed.length} could not be deleted: ${failed[0].message}`)
      setBulkDeleteOpen(false)
      await fetchTasks()
    } finally {
      setBulkDeleting(false)
    }
  }

  function resetNewForm() {
    setNewTaskName("")
    setNewTaskDurationValue("1")
    setNewTaskDurationUnit("hours")
  }

  function openNewTaskModal() {
    resetNewForm()
    setIsNewModalOpen(true)
  }

  function openEditModal(item: TaskItem) {
    setEditTaskItem(item)
    setEditTaskName(item.task)
    const parts = parseDurationParts(item.duration)
    setEditTaskDurationValue(parts.value)
    setEditTaskDurationUnit(parts.unit)
  }

  async function submitNewTask(e: React.FormEvent) {
    e.preventDefault()
    const taskName = newTaskName.trim()
    const duration = formatDurationValue(newTaskDurationValue, newTaskDurationUnit)

    if (!taskName || !duration) {
      toast.error("Please fill in all required fields.")
      return
    }

    try {
      setLoading(true)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ task: taskName, duration }),
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to create task")
      }

      toast.success("Task created successfully.")
      setIsNewModalOpen(false)
      resetNewForm()
      await fetchTasks()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create task")
    } finally {
      setLoading(false)
    }
  }

  async function submitEditTask(e: React.FormEvent) {
    e.preventDefault()
    if (!editTaskItem) return

    const taskName = editTaskName.trim()
    const duration = formatDurationValue(editTaskDurationValue, editTaskDurationUnit)

    if (!taskName || !duration) {
      toast.error("Please fill in all required fields.")
      return
    }

    try {
      setLoading(true)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/tasks/${editTaskItem.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ task: taskName, duration }),
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to update task")
      }

      toast.success("Task updated successfully.")
      setEditTaskItem(null)
      await fetchTasks()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update task")
    } finally {
      setLoading(false)
    }
  }

  async function toggleStatus(item: TaskItem) {
    const nextStatus: TaskStatus = item.status === "active" ? "archived" : "active"
    try {
      setLoading(true)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/tasks/${item.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: nextStatus }),
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to update task status")
      }

      toast.success(
        `Task ${nextStatus === "active" ? "activated" : "archived"} successfully.`
      )
      await fetchTasks()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update status")
    } finally {
      setLoading(false)
    }
  }

  async function handleDeleteTask() {
    if (!deleteConfirm) return
    try {
      setLoading(true)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/tasks/${deleteConfirm.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!response.ok) {
        const msg = await readApiError(response)
        throw new Error(msg || "Failed to delete task")
      }

      toast.success("Task deleted successfully.")
      setDeleteConfirm(null)
      await fetchTasks()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete task")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-base font-semibold tracking-tight text-foreground">
            Tasks
          </div>
          <div className="text-sm text-muted-foreground">
            Manage workflow tasks, remarks, and standard duration limits
          </div>
        </div>

        <button
          type="button"
          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-primary/90 focus:outline-none"
          onClick={openNewTaskModal}
        >
          <Plus className="size-3.5" />
          New Task
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        {/* Filters Bar */}
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between bg-muted/50">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-muted-foreground" htmlFor="taskEntries">
                Show
              </label>
              <select
                id="taskEntries"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setCurrentPage(1)
                }}
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground transition focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <span className="text-xs font-semibold text-muted-foreground">entries</span>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedStatusFilter}
                onChange={(e) => {
                  setSelectedStatusFilter(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/75" />
              <input
                id="taskSearch"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-9 w-full rounded-lg border border-border bg-card pl-8 pr-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/20"
                placeholder="Search task, duration..."
              />
            </div>
          </div>
        </div>

        <BulkActionBar
          count={selection.count}
          total={filteredTasks.length}
          noun="task"
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          onDelete={() => setBulkDeleteOpen(true)}
          busy={bulkDeleting}
        />

        {/* Table */}
        <div className="overflow-auto">
          {error ? (
            <div className="p-4 text-center text-sm text-destructive">Error: {error}</div>
          ) : null}
          {loading && tasks.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Loading tasks...</div>
          ) : null}
          <table className="data-table w-full min-w-[700px] text-center text-sm border-collapse [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-b-0 [&_tbody_tr]:transition-colors [&_th]:h-10 [&_th]:whitespace-nowrap">
            <thead className="bg-muted/60 text-muted-foreground">
              <tr>
                <th className="w-10 px-4 py-3 text-center">
                  <SelectCheckbox
                    label="Select all tasks on this page"
                    checked={headerCheck.checked}
                    indeterminate={headerCheck.indeterminate}
                    disabled={visibleIds.length === 0}
                    onChange={() => selection.togglePage(visibleIds)}
                  />
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground w-16">
                  ID
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                  Task / Remarks
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground w-40">
                  Standard Duration
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground w-28">
                  Status
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground w-64">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visibleTasks.map((t) => (
                <tr key={t.id} className={`hover:bg-muted/50 transition-colors ${selection.isSelected(t.id) ? "bg-primary/5" : ""}`}>
                  <td className="w-10 px-4 py-3 align-middle text-center">
                    <SelectCheckbox
                      label={`Select ${t.task}`}
                      checked={selection.isSelected(t.id)}
                      onChange={() => selection.toggle(t.id)}
                    />
                  </td>
                  <td className="px-4 py-3 align-middle text-center font-medium text-foreground/80">
                    {t.id}
                  </td>
                  <td className="px-4 py-3 align-middle text-left font-medium text-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="size-3.5 text-primary shrink-0" />
                      {t.task}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-middle text-center font-medium text-foreground/80 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-xs text-foreground/80 font-medium">
                      <Clock className="size-3 text-muted-foreground" />
                      {t.duration || "1 hour"}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-middle text-center">
                    <span
                      className={`inline-flex h-6 items-center rounded px-2 text-[11px] font-semibold ${
                        t.status === "active"
                          ? "bg-success/10 text-success ring-1 ring-inset ring-success/25"
                          : "bg-destructive text-white"
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-middle text-center">
                    <div className="flex flex-wrap items-center justify-center gap-1.5 min-w-[200px]">
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors text-foreground hover:bg-muted disabled:pointer-events-none"
                      >
                        <Pencil className="size-3 mr-1" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStatus(t)}
                        className={`inline-flex h-7 items-center justify-center rounded px-2.5 text-[11px] font-semibold text-white transition focus:outline-none ${
                          t.status === "active"
                            ? "bg-warning hover:bg-warning/90"
                            : "bg-success hover:bg-success/90"
                        }`}
                      >
                        {t.status === "active" ? "Archive" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm(t)}
                        className="inline-flex h-7 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-card px-2.5 text-xs font-medium shadow-xs transition-colors border-destructive/25 text-destructive hover:bg-destructive/10 disabled:pointer-events-none"
                      >
                        <Trash2 className="size-3 mr-1" />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {visibleTasks.length === 0 && !loading ? (
                <tr>
                  <td className="px-4 py-12 text-center text-sm text-muted-foreground" colSpan={6}>
                    No tasks found matching your criteria.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {filteredTasks.length > 0 ? (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
            <div>
              Showing{" "}
              <span className="font-semibold text-foreground">
                {(currentPage - 1) * pageSize + 1}
              </span>{" "}
              to{" "}
              <span className="font-semibold text-foreground">
                {Math.min(currentPage * pageSize, filteredTasks.length)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-foreground">{filteredTasks.length}</span>{" "}
              tasks
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center justify-center rounded border border-border bg-card px-3 text-xs font-semibold text-foreground/80 transition hover:bg-muted/50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(
                    (p) =>
                      p === 1 ||
                      p === totalPages ||
                      (p >= currentPage - 1 && p <= currentPage + 1)
                  )
                  .map((p, idx, arr) => {
                    const prevP = arr[idx - 1]
                    const showEllipsis = prevP && p - prevP > 1
                    return (
                      <div key={p} className="flex items-center">
                        {showEllipsis && <span className="px-1 text-muted-foreground/75">...</span>}
                        <button
                          type="button"
                          onClick={() => setCurrentPage(p)}
                          className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded px-2 text-xs font-semibold transition ${
                            currentPage === p
                              ? "bg-primary text-white shadow-sm"
                              : "border border-border bg-card text-foreground/80 hover:bg-muted/50"
                          }`}
                        >
                          {p}
                        </button>
                      </div>
                    )
                  })}
              </div>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-8 items-center justify-center rounded border border-border bg-card px-3 text-xs font-semibold text-foreground/80 transition hover:bg-muted/50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Datalist for Transfer Task Suggestions */}
      <datalist id="transfer-tasks-suggestions">
        {DEFAULT_TRANSFER_TASKS.map((taskName, idx) => (
          <option key={idx} value={taskName} />
        ))}
      </datalist>

      {/* Add New Task Modal */}
      {isNewModalOpen ? (() => {
        const q = newTaskName.trim().toLowerCase()
        const isExact = DEFAULT_TRANSFER_TASKS.some((t) => t.toLowerCase() === q)
        const suggestions = q && !isExact ? DEFAULT_TRANSFER_TASKS.filter((t) => t.toLowerCase().includes(q)) : DEFAULT_TRANSFER_TASKS
        return (
          <FormModal
            title="Add New Task"
            subtitle="A standard task used when transferring documents, with its time limit."
            icon={<ListChecks className="size-5" />}
            onClose={() => setIsNewModalOpen(false)}
            onSubmit={submitNewTask}
            footer={
              <>
                <button type="button" onClick={() => setIsNewModalOpen(false)} className={FORM_BTN_OUTLINE}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !newTaskName.trim() || !newTaskDurationValue.trim() || Number(newTaskDurationValue) <= 0}
                  className={FORM_BTN_PRIMARY}
                >
                  {loading ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                  Create Task
                </button>
              </>
            }
          >
            <Field
              label="Task / Remarks"
              htmlFor="newOfficeTaskName"
              required
              aside={<span className="text-[11px] text-muted-foreground">Pick a standard task or type your own</span>}
            >
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="newOfficeTaskName"
                  autoFocus
                  autoComplete="off"
                  value={newTaskName}
                  onChange={(e) => setNewTaskName(e.target.value)}
                  placeholder="e.g. For OBR signing"
                  className={`${FORM_INPUT} pl-9 ${newTaskName ? "pr-9" : ""}`}
                />
                {newTaskName ? (
                  <button
                    type="button"
                    onClick={() => setNewTaskName("")}
                    className="absolute right-2 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Clear task"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>
            </Field>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground/80">Standard tasks</span>
                <span className="text-[11px] text-muted-foreground">
                  {suggestions.length} of {DEFAULT_TRANSFER_TASKS.length}
                </span>
              </div>
              <div className="max-h-44 overflow-y-auto rounded-lg border border-border">
                {suggestions.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                    No standard task matches — “{newTaskName.trim()}” will be saved as a custom task.
                  </div>
                ) : (
                  <ul className="divide-y divide-border">
                    {suggestions.map((t) => {
                      const selected = newTaskName === t
                      return (
                        <li key={t}>
                          <button
                            type="button"
                            onClick={() => setNewTaskName(t)}
                            className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm transition ${
                              selected ? "bg-primary/8 text-primary" : "text-foreground/90 hover:bg-muted/50"
                            }`}
                          >
                            {selected ? (
                              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                            ) : (
                              <span className="mt-0.5 size-4 shrink-0 rounded-full border border-border" />
                            )}
                            <span className="leading-snug">{t}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>

            <Field label="Standard Duration Limit" htmlFor="newTaskDuration" required hint="Documents held longer than this are flagged as overdue.">
              <DurationInput
                id="newTaskDuration"
                value={newTaskDurationValue}
                unit={newTaskDurationUnit}
                onValueChange={setNewTaskDurationValue}
                onUnitChange={setNewTaskDurationUnit}
              />
            </Field>
          </FormModal>
        )
      })() : null}

      {/* Edit Task Modal */}
      {editTaskItem ? (
        <FormModal
          title="Edit Task"
          subtitle={editTaskItem.task}
          icon={<Pencil className="size-5" />}
          onClose={() => setEditTaskItem(null)}
          onSubmit={submitEditTask}
          footer={
            <>
              <button type="button" onClick={() => setEditTaskItem(null)} className={FORM_BTN_OUTLINE}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !editTaskName.trim() || !editTaskDurationValue.trim() || Number(editTaskDurationValue) <= 0}
                className={FORM_BTN_PRIMARY}
              >
                {loading ? <LoaderCircle className="size-4 animate-spin" /> : null}
                Save Changes
              </button>
            </>
          }
        >
          <Field label="Task / Remarks" htmlFor="editTaskNameField" required>
            <input
              id="editTaskNameField"
              list="transfer-tasks-suggestions"
              autoFocus
              value={editTaskName}
              onChange={(e) => setEditTaskName(e.target.value)}
              className={FORM_INPUT}
            />
          </Field>
          <Field label="Standard Duration Limit" htmlFor="editDurationField" required hint="Documents held longer than this are flagged as overdue.">
            <DurationInput
              id="editDurationField"
              value={editTaskDurationValue}
              unit={editTaskDurationUnit}
              onValueChange={setEditTaskDurationValue}
              onUnitChange={setEditTaskDurationUnit}
            />
          </Field>
        </FormModal>
      ) : null}

      <BulkDeleteModal
        open={bulkDeleteOpen}
        count={selection.count}
        noun="task"
        previewNames={tasks.filter((t) => selection.isSelected(t.id)).map((t) => t.task)}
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
            <div className="border-b border-border px-4 py-3 bg-muted/50">
              <div className="text-sm font-semibold text-foreground">Delete Task</div>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-sm text-muted-foreground">
                Are you sure you want to delete task{" "}
                <span className="font-semibold text-foreground">"{deleteConfirm.task}"</span>?
              </p>
              <p className="text-xs text-destructive">
                This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/50 px-4 py-3">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-card px-4 text-xs font-semibold text-foreground/80 transition hover:bg-muted/50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleDeleteTask}
                className="inline-flex h-9 items-center justify-center rounded-md bg-destructive px-4 text-xs font-semibold text-white transition hover:bg-destructive/90 disabled:opacity-60"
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
