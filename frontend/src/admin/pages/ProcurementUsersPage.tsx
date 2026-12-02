import { useEffect, useMemo, useState } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "../../lib/toast"
import { BulkActionBar, BulkDeleteModal, SelectCheckbox } from "../../components/admin/BulkSelect"
import { deleteManyByIds, useRowSelection } from "../../components/admin/bulkSelection"
import { FolderBreadcrumb, OfficeFolderGrid } from "../../components/admin/OfficeFolders"
import { acronymsFrom } from "../../utils/officeAcronym"

type UserType = "staff" | "viewer"

type UserStatus = "active" | "archived"

type ProcurementUserRow = {
  id: string
  office: string
  fullName: string
  username: string
  dateCreated: string
  type: UserType
  status: UserStatus
}

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

type ProcurementUsersPageProps = {
  title?: string
  subtitle?: string
}

type NewUserFormModel = {
  username: string
  type: UserType
  firstName: string
  middleName: string
  lastName: string
  password: string
  confirmPassword: string
}

const typeBadgeClass: Record<UserType, string> = {
  staff: "bg-info/10 text-info ring-1 ring-inset ring-info/25",
  viewer: "bg-primary text-white",
}

const statusBadgeClass: Record<UserStatus, string> = {
  active: "bg-success/10 text-success ring-1 ring-inset ring-success/25",
  archived: "bg-destructive text-white",
}

export default function ProcurementUsersPage({ title = "Users" }: ProcurementUsersPageProps) {
  const [office, setOffice] = useState("")
  const [officeOptions, setOfficeOptions] = useState<string[]>([])
  const [officeAcronyms, setOfficeAcronyms] = useState<Record<string, string>>({})
  const [rows, setRows] = useState<ProcurementUserRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [query, setQuery] = useState("")
  const [pageSize, setPageSize] = useState(10)

  const [isNewUserOpen, setIsNewUserOpen] = useState(false)
  const [resetPasswordUser, setResetPasswordUser] = useState<ProcurementUserRow | null>(null)
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<ProcurementUserRow | null>(null)
  const [moveOfficeUser, setMoveOfficeUser] = useState<ProcurementUserRow | null>(null)
  const [moveOfficeTarget, setMoveOfficeTarget] = useState("")
  const [moveOfficeError, setMoveOfficeError] = useState<string | null>(null)
  const [moveOfficeBusy, setMoveOfficeBusy] = useState(false)

  async function confirmDeleteUser() {
    if (!deleteConfirmUser) return
    try {
      setLoading(true)
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/procurementusers/${deleteConfirmUser.id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        const msg = await response.text().catch(() => '')
        throw new Error(msg || 'Failed to delete procurement user')
      }

      await fetchUsers()
      setDeleteConfirmUser(null)
      toast.success('Procurement user account deleted successfully.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete procurement user')
    } finally {
      setLoading(false)
    }
  }

  const [newUser, setNewUser] = useState<NewUserFormModel>({
    username: "",
    type: "staff",
    firstName: "",
    middleName: "",
    lastName: "",
    password: "",
    confirmPassword: "",
  })

  const [newUserError, setNewUserError] = useState<string | null>(null)

  const officeFiltered = useMemo(() => {
    if (!office) return []
    return rows
  }, [office, rows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return officeFiltered
    return officeFiltered.filter((r) => {
      return (
        String(r.id).includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.username.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
      )
    })
  }, [officeFiltered, query])

  const visible = useMemo(() => filtered.slice(0, pageSize), [filtered, pageSize])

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
      const { deleted, failed } = await deleteManyByIds(`${API_URL}/procurementusers`, ids)
      if (deleted.length > 0) toast.success(`${deleted.length} procurement user account${deleted.length === 1 ? "" : "s"} deleted.`)
      if (failed.length > 0) toast.error(`${failed.length} could not be deleted: ${failed[0].message}`)
      setBulkDeleteOpen(false)
      await fetchUsers()
    } finally {
      setBulkDeleting(false)
    }
  }

  function resetNewUserForm() {
    setNewUser({
      username: "",
      type: "staff",
      firstName: "",
      middleName: "",
      lastName: "",
      password: "",
      confirmPassword: "",
    })
    setNewUserError(null)
  }

  // Load offices for the dropdown so Procurement Users is always connected
  // to the current Offices list (admin side).
  useEffect(() => {
    ;(async () => {
      try {
        const token = localStorage.getItem("token")
        const response = await fetch(`${API_URL}/offices`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) return

        const data = await response.json().catch(() => null)
        const offices: string[] = Array.isArray(data?.offices)
          ? data.offices
              .filter((o: any) => o && typeof o.name === "string")
              .map((o: any) => String(o.name || "").trim())
              .filter((n: string) => n)
          : []

        // Ensure unique, sorted list
        const uniqueSorted = Array.from(new Set(offices)).sort((a, b) => a.localeCompare(b))
        setOfficeOptions(uniqueSorted)
        setOfficeAcronyms(acronymsFrom(data?.departments ?? data?.offices))
      } catch {
        // ignore; dropdown will just be empty if offices cannot be loaded
      }
    })()
  }, [])

  function toggleArchive(user: ProcurementUserRow) {
    ;(async () => {
      try {
        const token = localStorage.getItem('token')
        const response = await fetch(`${API_URL}/procurementusers/${user.id}/toggle-status`, {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })

        if (!response.ok) throw new Error('Failed to update status')
        await fetchUsers(office)
        toast.success('User status updated successfully.')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to update status')
      }
    })()
  }

  async function fetchUsers(selectedOffice: string = office) {
    if (!selectedOffice) return
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/procurementusers?office=${encodeURIComponent(selectedOffice)}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      if (!response.ok) {
        throw new Error('Failed to fetch users')
      }

      const data = await response.json()
      const mappedUsers = data.users.map((u: any) => ({
        id: u._id,
        office: u.office,
        fullName: u.fullName,
        username: u.username,
        dateCreated: new Date(u.createdAt).toLocaleString(undefined, {
          year: "numeric",
          month: "long",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }),
        type: u.type,
        status: u.status,
      }))
      setRows(mappedUsers)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!office) {
      setRows([])
      setError(null)
      setLoading(false)
      fetchOfficeCounts()
      return
    }
    fetchUsers(office)
  }, [office])

  // Per-office user counts shown on the folder cards.
  const [officeCounts, setOfficeCounts] = useState<Record<string, number>>({})
  const [countsLoading, setCountsLoading] = useState(false)

  async function fetchOfficeCounts() {
    try {
      setCountsLoading(true)
      const token = localStorage.getItem("token")
      const response = await fetch(`${API_URL}/procurementusers`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) return
      const data = (await response.json().catch(() => null)) as { users?: { office?: string }[] } | null
      const counts: Record<string, number> = {}
      for (const u of data?.users ?? []) {
        const key = String(u.office || "").trim()
        if (key) counts[key] = (counts[key] ?? 0) + 1
      }
      setOfficeCounts(counts)
    } catch {
      // counts are optional; folders still render without them
    } finally {
      setCountsLoading(false)
    }
  }
  function openOffice(next: string) {
    setOffice(next)
    setQuery("")
    setPageSize(10)
  }

  function submitNewUser(e: React.FormEvent) {
    e.preventDefault()

    const officeValue = office.trim()
    const firstName = newUser.firstName.trim()
    const middleName = newUser.middleName.trim()
    const lastName = newUser.lastName.trim()
    const username = newUser.username.trim()
    const password = newUser.password
    const confirmPassword = newUser.confirmPassword

    if (!officeValue) {
      setNewUserError("Please select an office first.")
      return
    }

    if (!firstName || !lastName || !username || !password || !confirmPassword) {
      setNewUserError("Please fill out all required fields.")
      return
    }

    if (password !== confirmPassword) {
      setNewUserError("Password and Confirm Password do not match.")
      return
    }

    setNewUserError(null)

    ;(async () => {
      try {
        const token = localStorage.getItem('token')
        const response = await fetch(`${API_URL}/procurementusers`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            office: officeValue,
            firstName,
            middleName,
            lastName,
            username,
            password,
            type: newUser.type,
          })
        })

        const raw = await response.text()
        let data: any = null
        try {
          data = raw ? JSON.parse(raw) : null
        } catch {
          data = null
        }

        if (!response.ok) {
          setNewUserError(data?.message || raw || 'Failed to create user')
          return
        }

        setIsNewUserOpen(false)
        resetNewUserForm()
        await fetchUsers(officeValue)
        toast.success('User added successfully.')
      } catch (err) {
        setNewUserError(err instanceof Error ? err.message : 'Failed to create user')
        toast.error(err instanceof Error ? err.message : 'Failed to create user')
      }
    })()
  }

  async function resetPassword(user: ProcurementUserRow) {
    try {
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/procurementusers/${user.id}/reset-password`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      })

      const raw = await response.text().catch(() => '')
      let data: any = null
      try {
        data = raw ? JSON.parse(raw) : null
      } catch {
        data = null
      }

      if (!response.ok) {
        throw new Error(data?.message || raw || 'Failed to reset password')
      }

      toast.success(`Password reset successfully! Default password: ${String(data?.defaultPassword || 'p@ssw0rd')}`)
      setResetPasswordUser(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset password')
    }
  }

  const isNewUserModalOpen = isNewUserOpen
  const isResetPasswordModalOpen = resetPasswordUser !== null
  const isMoveOfficeModalOpen = moveOfficeUser !== null

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-base font-semibold tracking-tight text-foreground">{title}</div>
          <div className="text-sm text-muted-foreground">Manage procurement users per office</div>
        </div>

        {office ? (
          <button
            type="button"
            className="inline-flex h-8 items-center justify-center rounded-md bg-info/10 px-3 text-sm font-semibold text-info shadow-sm ring-1 ring-inset ring-info/25 transition hover:bg-info/15 focus:outline-none focus-visible:outline-none"
            onClick={() => {
              resetNewUserForm()
              setIsNewUserOpen(true)
            }}
            title={`Create a new user in ${office}`}
          >
            New User
          </button>
        ) : null}
      </div>

      <FolderBreadcrumb rootLabel="All Offices" current={office} onBack={() => setOffice("")} />

      {!office ? (
        <OfficeFolderGrid
          offices={officeOptions}
          acronyms={officeAcronyms}
          counts={officeCounts}
          countsLoading={countsLoading}
          title="Offices"
          subtitle="Open an office folder to manage its procurement users"
          onOpen={openOffice}
        />
      ) : null}

      {office ? (
      <div className="rounded-lg border border-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-foreground">User List</div>
            <div className="text-xs text-muted-foreground">{office ? `Office: ${office}` : "Select an office to view users"}</div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground" htmlFor="entries">
                Show
              </label>
              <select
                id="entries"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-9 rounded-md border border-border bg-card px-2 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                disabled={!office}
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
              <label className="sr-only" htmlFor="search">
                Search:
              </label>
              <input
                id="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-9 w-full min-w-56 rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                placeholder="id, name, username..."
                disabled={!office}
              />
            </div>
          </div>
        </div>

        <BulkActionBar
          count={selection.count}
          total={filtered.length}
          noun="user"
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          onDelete={() => setBulkDeleteOpen(true)}
          busy={bulkDeleting}
        />

        <div className="overflow-auto">
          {error ? (
            <div className="p-4 text-center text-sm text-destructive">Error: {error}</div>
          ) : loading ? (
            <div className="p-4 text-center text-sm text-muted-foreground">Loading users...</div>
          ) : (
            <table className="data-table w-full min-w-[900px] text-center text-sm border-collapse [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-b-0 [&_tbody_tr]:transition-colors [&_th]:h-10 [&_th]:whitespace-nowrap">
              <thead className="bg-muted/60 text-muted-foreground">
                <tr>
                  <th className="w-10 px-4 py-3 text-center">
                    <SelectCheckbox
                      label="Select all users on this page"
                      checked={headerCheck.checked}
                      indeterminate={headerCheck.indeterminate}
                      disabled={visibleIds.length === 0}
                      onChange={() => selection.togglePage(visibleIds)}
                    />
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Full Name</th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Username</th>
                  <th className="hidden md:table-cell px-4 py-3 text-center text-xs font-medium text-muted-foreground">Date Created</th>
                  <th className="hidden md:table-cell px-4 py-3 text-center text-xs font-medium text-muted-foreground">Type</th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {office ? (
                  visible.length > 0 ? (
                    visible.map((r) => (
                      <tr key={r.id} className={`hover:bg-muted/50 ${selection.isSelected(r.id) ? "bg-primary/5" : ""}`}>
                        <td className="w-10 px-4 py-3 align-middle text-center">
                          <SelectCheckbox
                            label={`Select ${r.fullName}`}
                            checked={selection.isSelected(r.id)}
                            onChange={() => selection.toggle(r.id)}
                          />
                        </td>
                        <td className="px-4 py-3 align-middle text-center font-medium text-foreground">{r.fullName}</td>
                        <td className="px-4 py-3 align-middle text-center text-foreground/80">{r.username}</td>
                        <td className="hidden md:table-cell px-4 py-3 align-middle text-center text-foreground/80">{r.dateCreated}</td>
                        <td className="hidden md:table-cell px-4 py-3 align-middle text-center">
                          <span
                            className={`inline-flex h-6 items-center rounded px-2 text-[11px] font-semibold ${typeBadgeClass[r.type]}`}
                          >
                            {r.type}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-middle text-center">
                          <span
                            className={`inline-flex h-6 items-center rounded px-2 text-[11px] font-semibold ${statusBadgeClass[r.status]}`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-middle text-center">
                          <div className="flex flex-wrap items-center justify-center gap-1.5 min-w-[200px]">
                            <button
                              type="button"
                              className={`inline-flex h-8 items-center justify-center rounded-md px-3 text-xs font-semibold text-white transition focus:outline-none focus-visible:outline-none ${
                                r.status === "active"
                                  ? "bg-destructive hover:bg-destructive/90"
                                  : "bg-success hover:bg-success/90"
                              }`}
                              onClick={() => toggleArchive(r)}
                            >
                              {r.status === "active" ? "Archive" : "Activate"}
                            </button>
                            <button
                              type="button"
                              className="inline-flex h-8 items-center justify-center rounded-md bg-warning/70 px-3 text-xs font-semibold text-foreground transition hover:bg-warning/35 focus:outline-none focus-visible:outline-none"
                              onClick={() => setResetPasswordUser(r)}
                            >
                              Reset Password
                            </button>
                            <button
                              type="button"
                              className="inline-flex h-8 items-center justify-center rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                              onClick={() => {
                                setMoveOfficeUser(r)
                                setMoveOfficeTarget("")
                                setMoveOfficeError(null)
                                setMoveOfficeBusy(false)
                              }}
                            >
                              Move Office
                            </button>
                            <button
                              type="button"
                              className="inline-flex h-8 items-center justify-center rounded-md bg-destructive/90 px-3 text-xs font-semibold text-white transition hover:bg-destructive/90 focus:outline-none focus-visible:outline-none"
                              onClick={() => setDeleteConfirmUser(r)}
                            >
                              <Trash2 className="size-3.5 mr-1" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="px-4 py-10 text-center text-sm text-muted-foreground" colSpan={7}>
                        No results.
                      </td>
                    </tr>
                  )
                ) : (
                  <tr>
                    <td className="px-4 py-10 text-center text-sm text-muted-foreground" colSpan={7}>
                      Select an office to view users.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
      ) : null}

      {isNewUserModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) {
              setIsNewUserOpen(false)
            }
          }}
        >
          <div className="flex max-h-[80vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-foreground">New User for {office}</div>
              </div>
            </div>

            <form onSubmit={submitNewUser} className="flex-1 space-y-4 overflow-auto p-4">
              {newUserError ? (
                <div className="rounded-md border border-destructive/25 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                  {newUserError}
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground/80" htmlFor="nuFirstName">
                    First Name
                  </label>
                  <input
                    id="nuFirstName"
                    value={newUser.firstName}
                    onChange={(e) => setNewUser((p) => ({ ...p, firstName: e.target.value }))}
                    className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground/80" htmlFor="nuMiddleName">
                    Middle Name
                  </label>
                  <input
                    id="nuMiddleName"
                    value={newUser.middleName}
                    onChange={(e) => setNewUser((p) => ({ ...p, middleName: e.target.value }))}
                    className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground/80" htmlFor="nuLastName">
                    Last Name
                  </label>
                  <input
                    id="nuLastName"
                    value={newUser.lastName}
                    onChange={(e) => setNewUser((p) => ({ ...p, lastName: e.target.value }))}
                    className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground/80" htmlFor="nuType">
                    Type
                  </label>
                  <select
                    id="nuType"
                    value={newUser.type}
                    onChange={(e) => setNewUser((p) => ({ ...p, type: e.target.value as UserType }))}
                    className="h-9 w-full rounded-md border border-border bg-card px-2 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  >
                    <option value="staff">Staff</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground/80" htmlFor="nuUsername">
                    Username
                  </label>
                  <input
                    id="nuUsername"
                    value={newUser.username}
                    onChange={(e) => setNewUser((p) => ({ ...p, username: e.target.value }))}
                    className="h-9 w-full rounded-md border border-border bg-muted/50 px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground/80" htmlFor="nuPassword">
                    Password
                  </label>
                  <input
                    id="nuPassword"
                    type="password"
                    value={newUser.password}
                    onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
                    className="h-9 w-full rounded-md border border-border bg-muted/50 px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground/80" htmlFor="nuConfirmPassword">
                    Confirm Password
                  </label>
                  <input
                    id="nuConfirmPassword"
                    type="password"
                    value={newUser.confirmPassword}
                    onChange={(e) => setNewUser((p) => ({ ...p, confirmPassword: e.target.value }))}
                    className="h-9 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="submit"
                  className="inline-flex h-9 items-center justify-center rounded bg-success/10 px-4 text-sm font-semibold text-success transition hover:bg-success/15 focus:outline-none focus-visible:outline-none ring-1 ring-inset ring-success/25"
                >
                  Submit
                </button>
                <button
                  type="button"
                  onClick={() => setIsNewUserOpen(false)}
                  className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-semibold text-foreground transition hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                >
                  Close
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {isResetPasswordModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) {
              setResetPasswordUser(null)
            }
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-end px-4 pt-4">
            </div>

            <div className="space-y-3 px-6 pb-6 text-center">
              <div className="mx-auto grid size-16 place-items-center rounded-full border-2 border-warning/40 text-warning">
                <span className="text-3xl font-semibold">!</span>
              </div>
              <div className="text-2xl font-semibold tracking-tight text-foreground">Are you sure?</div>
              <div className="text-sm text-muted-foreground">
                The account password will be change to <span className="font-semibold text-foreground">p@ssw0rd</span>
              </div>

              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  className="inline-flex h-10 items-center justify-center rounded-md bg-info/10 px-6 text-sm font-semibold text-info transition hover:bg-info/15 focus:outline-none focus-visible:outline-none ring-1 ring-inset ring-info/25"
                  onClick={() => {
                    if (!resetPasswordUser) return
                    resetPassword(resetPasswordUser)
                  }}
                >
                  Yes, Sure!
                </button>
                <button
                  type="button"
                  className="inline-flex h-10 items-center justify-center rounded-md bg-destructive px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-destructive/90 focus:outline-none focus-visible:outline-none"
                  onClick={() => setResetPasswordUser(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isMoveOfficeModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) {
              setMoveOfficeUser(null)
            }
          }}
        >
          <div className="w-full max-w-lg overflow-hidden rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-foreground">Move Office</div>
                <div className="truncate text-xs text-muted-foreground">{moveOfficeUser?.fullName}</div>
              </div>
            </div>

            <div className="space-y-3 p-4">
              {moveOfficeError ? (
                <div className="rounded-md border border-destructive/25 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                  {moveOfficeError}
                </div>
              ) : null}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground/80" htmlFor="moveOfficeTarget">
                  Target Office
                </label>
                <select
                  id="moveOfficeTarget"
                  value={moveOfficeTarget}
                  onChange={(e) => setMoveOfficeTarget(e.target.value)}
                  className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:outline-none"
                >
                  <option value="">-- Please Select --</option>
                  {officeOptions.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  className={`inline-flex h-10 items-center justify-center rounded-md px-6 text-sm font-semibold text-white shadow-sm transition focus:outline-none focus-visible:outline-none ${
                    moveOfficeBusy || !moveOfficeTarget
                      ? "cursor-not-allowed bg-input"
                      : "bg-info hover:bg-info/90"
                  }`}
                  disabled={moveOfficeBusy || !moveOfficeTarget}
                  onClick={() => {
                    if (!moveOfficeUser) return
                    if (!moveOfficeTarget) return
                    setMoveOfficeBusy(true)
                    setMoveOfficeError(null)
                    ;(async () => {
                      try {
                        const token = localStorage.getItem('token')
                        const response = await fetch(`${API_URL}/procurementusers/${moveOfficeUser.id}`, {
                          method: 'PATCH',
                          headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                          },
                          body: JSON.stringify({ office: moveOfficeTarget })
                        })

                        const raw = await response.text()
                        let data: any = null
                        try {
                          data = raw ? JSON.parse(raw) : null
                        } catch {
                          data = null
                        }

                        if (!response.ok) {
                          setMoveOfficeError(data?.message || raw || 'Failed to move user')
                          return
                        }

                        setMoveOfficeUser(null)
                        if (office) {
                          await fetchUsers(office)
                        }
                        toast.success('User moved successfully.')
                      } catch (err) {
                        setMoveOfficeError(err instanceof Error ? err.message : 'Failed to move user')
                        toast.error(err instanceof Error ? err.message : 'Failed to move user')
                      } finally {
                        setMoveOfficeBusy(false)
                      }
                    })()
                  }}
                >
                  Move
                </button>
                <button
                  type="button"
                  className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-card px-6 text-sm font-semibold text-foreground shadow-sm transition hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
                  onClick={() => setMoveOfficeUser(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <BulkDeleteModal
        open={bulkDeleteOpen}
        count={selection.count}
        noun="procurement user account"
        previewNames={rows.filter((r) => selection.isSelected(r.id)).map((r) => `${r.fullName} (@${r.username})`)}
        warning="These users will no longer be able to log in. This action cannot be undone."
        busy={bulkDeleting}
        onCancel={() => setBulkDeleteOpen(false)}
        onConfirm={confirmBulkDelete}
      />

      {/* Delete Confirmation Modal */}
      {deleteConfirmUser ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) {
              setDeleteConfirmUser(null)
            }
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-lg border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="text-sm font-semibold text-foreground">Delete Procurement User Account</div>
            </div>
            <div className="px-4 py-4 text-sm text-foreground/80">
              Are you sure you want to permanently delete procurement user <span className="font-semibold">"{deleteConfirmUser.fullName}" (@{deleteConfirmUser.username})</span>? This user will no longer be able to log in.
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/50 px-4 py-3">
              <button
                type="button"
                onClick={() => setDeleteConfirmUser(null)}
                className="inline-flex h-9 items-center justify-center rounded-md border border-border bg-card px-4 text-sm font-semibold text-foreground transition hover:bg-muted/50 focus:outline-none focus-visible:outline-none"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteUser}
                disabled={loading}
                className="inline-flex h-9 items-center justify-center rounded bg-destructive px-4 text-sm font-semibold text-white transition hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:outline-none"
              >
                Delete User
              </button>
            </div>
          </div>
        </div>
      ) : null}

    </div>
  )
}
