import { useEffect, useMemo, useState } from "react"
import { ArrowRightLeft, AtSign, Trash2, UserPen, UserPlus } from "lucide-react"
import { Field, FormError, FormModal, FormSection, PasswordInput } from "../../components/admin/FormModal"
import { FORM_BTN_OUTLINE, FORM_BTN_PRIMARY, FORM_INPUT } from "../../components/admin/formStyles"
import { toast } from "../../lib/toast"
import { BulkActionBar, BulkDeleteModal, SelectCheckbox } from "../../components/admin/BulkSelect"
import { deleteManyByIds, useRowSelection } from "../../components/admin/bulkSelection"
import { FolderBreadcrumb, OfficeFolderGrid } from "../../components/admin/OfficeFolders"
import { acronymsFrom } from "../../utils/officeAcronym"
import { MoveUserModal } from "../../components/admin/MoveUserModal"

type UserStatus = "active" | "archived"

type EndUserRow = {
  id: string
  office: string
  fullName: string
  username: string
  firstName: string
  middleName: string
  lastName: string
  dateCreated: string
  status: UserStatus
}

type EndUserEditModel = {
  office: string
  status: UserStatus
  firstName: string
  middleName: string
  lastName: string
  username: string
}

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

type EndUsersPageProps = {
  title?: string
  subtitle?: string
}

type NewUserFormModel = {
  office: string
  username: string
  firstName: string
  middleName: string
  lastName: string
  password: string
  confirmPassword: string
}

const statusBadgeClass: Record<UserStatus, string> = {
  active: "bg-success/10 text-success ring-1 ring-inset ring-success/25",
  archived: "bg-destructive text-white",
}

export default function EndUsersPage({ title = "End Users" }: EndUsersPageProps) {
  const [office, setOffice] = useState("")
  const [officeOptions, setOfficeOptions] = useState<string[]>([])
  const [officeAcronyms, setOfficeAcronyms] = useState<Record<string, string>>({})
  const [rows, setRows] = useState<EndUserRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [pageSize, setPageSize] = useState(10)

  const [isNewUserOpen, setIsNewUserOpen] = useState(false)
  const [resetPasswordUser, setResetPasswordUser] = useState<EndUserRow | null>(null)
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<EndUserRow | null>(null)
  const [moveUserRow, setMoveUserRow] = useState<EndUserRow | null>(null)
  const [editUserRow, setEditUserRow] = useState<EndUserRow | null>(null)
  const [editUser, setEditUser] = useState<EndUserEditModel | null>(null)
  const [editUserError, setEditUserError] = useState<string | null>(null)

  async function confirmDeleteUser() {
    if (!deleteConfirmUser) return
    try {
      setLoading(true)
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/endusers/${deleteConfirmUser.id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        const msg = await response.text().catch(() => '')
        throw new Error(msg || 'Failed to delete user')
      }

      await fetchUsers()
      setDeleteConfirmUser(null)
      toast.success('User account deleted successfully.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete user')
    } finally {
      setLoading(false)
    }
  }

  const [newUser, setNewUser] = useState<NewUserFormModel>({
    office: "",
    username: "",
    firstName: "",
    middleName: "",
    lastName: "",
    password: "",
    confirmPassword: "",
  })

  const [newUserError, setNewUserError] = useState<string | null>(null)

  const officeCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const r of rows) {
      const key = String(r.office || "").trim()
      if (key) counts[key] = (counts[key] ?? 0) + 1
    }
    return counts
  }, [rows])

  const officeFiltered = useMemo(() => {
    if (!office) return []
    return rows.filter((r) => String(r.office || "").trim() === office)
  }, [office, rows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return officeFiltered
    return officeFiltered.filter((r) => {
      return (
        String(r.id).includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.username.toLowerCase().includes(q) ||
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
      const { deleted, failed } = await deleteManyByIds(`${API_URL}/endusers`, ids)
      if (deleted.length > 0) toast.success(`${deleted.length} user account${deleted.length === 1 ? "" : "s"} deleted.`)
      if (failed.length > 0) toast.error(`${failed.length} could not be deleted: ${failed[0].message}`)
      setBulkDeleteOpen(false)
      await fetchUsers()
    } finally {
      setBulkDeleting(false)
    }
  }

  function resetNewUserForm() {
    setNewUser({
      office: office,
      username: "",
      firstName: "",
      middleName: "",
      lastName: "",
      password: "",
      confirmPassword: "",
    })
    setNewUserError(null)
  }

  // Load departments for the dropdown so End Users is always connected
  // to the current Department List (admin side).
  useEffect(() => {
    ;(async () => {
      try {
        const token = localStorage.getItem("token")
        const response = await fetch(`${API_URL}/departments`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) return

        const data = await response.json().catch(() => null)
        const departments: string[] = Array.isArray(data?.departments)
          ? data.departments
              .filter((d: any) => d && typeof d.name === "string")
              .map((d: any) => String(d.name || "").trim())
              .filter((n: string) => n)
          : []

        const uniqueSorted = Array.from(new Set(departments)).sort((a, b) => a.localeCompare(b))
        setOfficeOptions(uniqueSorted)
        setOfficeAcronyms(acronymsFrom(data?.departments ?? data?.offices))
      } catch {
        // ignore
      }
    })()
  }, [])

  // Fetch users from API
  useEffect(() => {
    fetchUsers()
  }, [])

  async function fetchUsers() {
    try {
      setLoading(true)
      setError(null)
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/endusers`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      if (!response.ok) {
        throw new Error('Failed to fetch users')
      }

      const data = await response.json()
      // Map backend data to frontend format
      const mappedUsers = data.users.map((u: any) => ({
        id: u._id,
        office: u.office,
        fullName: u.fullName,
        username: u.username,
        firstName: u.firstName,
        middleName: u.middleName,
        lastName: u.lastName,
        dateCreated: new Date(u.createdAt).toLocaleString(undefined, {
          year: "numeric",
          month: "long",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }),
        status: u.status,
      }))
      setRows(mappedUsers)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  async function toggleArchive(user: EndUserRow) {
    try {
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/endusers/${user.id}/toggle-status`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        throw new Error('Failed to update status')
      }

      // Refresh the user list
      await fetchUsers()
      toast.success('User status updated successfully.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update status')
    }
  }

  async function submitNewUser(e: React.FormEvent) {
    e.preventDefault()

    const officeValue = newUser.office.trim()
    const firstName = newUser.firstName.trim()
    const middleName = newUser.middleName.trim()
    const lastName = newUser.lastName.trim()
    const username = newUser.username.trim()
    const password = newUser.password
    const confirmPassword = newUser.confirmPassword

    if (!officeValue || !firstName || !lastName || !username || !password || !confirmPassword) {
      setNewUserError("Please fill out all required fields.")
      return
    }

    if (password !== confirmPassword) {
      setNewUserError("Password and Confirm Password do not match.")
      return
    }

    setNewUserError(null)

    try {
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/endusers`, {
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
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setNewUserError(data.message || 'Failed to create user')
        return
      }

      // Refresh the user list
      await fetchUsers()
      setIsNewUserOpen(false)
      resetNewUserForm()
      toast.success('User added successfully.')
    } catch (err) {
      setNewUserError(err instanceof Error ? err.message : 'Failed to create user')
      toast.error(err instanceof Error ? err.message : 'Failed to create user')
    }
  }

  const isNewUserModalOpen = isNewUserOpen
  const isResetPasswordModalOpen = resetPasswordUser !== null
  const isEditUserModalOpen = editUserRow !== null && editUser !== null

  async function submitEditUser(e: React.FormEvent) {
    e.preventDefault()
    if (!editUserRow || !editUser) return

    const officeValue = editUser.office.trim()
    const firstName = editUser.firstName.trim()
    const middleName = editUser.middleName.trim()
    const lastName = editUser.lastName.trim()
    const username = editUser.username.trim()
    const status = editUser.status

    if (!officeValue || !firstName || !lastName || !username) {
      setEditUserError("Please fill out all required fields.")
      return
    }

    setEditUserError(null)

    try {
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/endusers/${editUserRow.id}`, {
        method: 'PATCH',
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
          status,
        })
      })

      const data = await response.json()

      if (!response.ok) {
        setEditUserError(data.message || 'Failed to update user')
        return
      }

      await fetchUsers()
      setEditUserRow(null)
      setEditUser(null)
      toast.success('User updated successfully.')
    } catch (err) {
      setEditUserError(err instanceof Error ? err.message : 'Failed to update user')
      toast.error(err instanceof Error ? err.message : 'Failed to update user')
    }
  }

  async function resetPassword(user: EndUserRow) {
    try {
      const token = localStorage.getItem('token')
      const response = await fetch(`${API_URL}/endusers/${user.id}/reset-password`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        throw new Error('Failed to reset password')
      }

      const data = await response.json()
      toast.success(`Password reset successfully! Default password: ${data.defaultPassword}`)
      setResetPasswordUser(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset password')
    }
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-2xl font-semibold tracking-tight text-foreground">{title}</div>
          <div className="mt-1 text-sm text-muted-foreground">Provincial office department staff and end-user directory</div>
        </div>

        <button
          type="button"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-primary/90 focus:outline-none focus-visible:outline-none"
          onClick={() => {
            resetNewUserForm()
            setIsNewUserOpen(true)
          }}
        >
          + New End User
        </button>
      </div>

      <FolderBreadcrumb rootLabel="All Offices" current={office} onBack={() => setOffice("")} />

      {!office ? (
        <OfficeFolderGrid
          offices={officeOptions}
          acronyms={officeAcronyms}
          counts={officeCounts}
          countsLoading={loading && rows.length === 0}
          title="Offices"
          subtitle="Open an office folder to manage its end users"
          onOpen={(o) => {
            setOffice(o)
            setQuery("")
            setPageSize(10)
          }}
        />
      ) : null}

      {office ? (
      <div className="overflow-hidden rounded-lg border border-border/80 bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between bg-muted/50">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="entries">
              Show
            </label>
            <select
              id="entries"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="text-xs font-medium text-muted-foreground">entries</span>
          </div>

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="search">
              Search:
            </label>
            <input
              id="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-9 w-full min-w-56 rounded-lg border border-border bg-card px-3 text-xs text-foreground placeholder:text-muted-foreground/75 transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
              placeholder="ID, name, username..."
            />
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
            <div className="p-4 text-center text-sm text-destructive">
              Error: {error}
            </div>
          ) : loading && office ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              Loading users...
            </div>
          ) : (
          <table className="data-table w-full min-w-[900px] text-center text-sm border-collapse [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-b-0 [&_tbody_tr]:transition-colors [&_th]:h-10 [&_th]:whitespace-nowrap">
            <thead className="bg-muted/60 text-muted-foreground border-b border-border">
              <tr>
                <th className="w-10 px-4 py-3.5 text-center">
                  <SelectCheckbox
                    label="Select all users on this page"
                    checked={headerCheck.checked}
                    indeterminate={headerCheck.indeterminate}
                    disabled={visibleIds.length === 0}
                    onChange={() => selection.togglePage(visibleIds)}
                  />
                </th>
                <th className="hidden md:table-cell px-4 py-3.5 text-center text-xs font-medium text-muted-foreground">Office</th>
                <th className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground">Full Name</th>
                <th className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground">Username</th>
                <th className="hidden md:table-cell px-4 py-3.5 text-center text-xs font-medium text-muted-foreground">Date Created</th>
                <th className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground">Action</th>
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
                      <td className="hidden md:table-cell px-4 py-3 align-middle text-center text-foreground/80">{r.office}</td>
                      <td className="px-4 py-3 align-middle text-center font-medium text-foreground">{r.fullName}</td>
                      <td className="px-4 py-3 align-middle text-center text-foreground/80">{r.username}</td>
                      <td className="hidden md:table-cell px-4 py-3 align-middle text-center text-foreground/80">{r.dateCreated}</td>
                      <td className="px-4 py-3 align-middle text-center">
                        <span className={`inline-flex h-6 items-center rounded px-2 text-[11px] font-semibold ${statusBadgeClass[r.status]}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-middle text-center">
                        <div className="flex flex-wrap items-center justify-center gap-1.5 min-w-[200px]">
                          <button
                            type="button"
                            className="inline-flex h-8 items-center justify-center rounded-md bg-info/10 px-3 text-xs font-semibold text-info transition hover:bg-info/15 focus:outline-none focus-visible:outline-none ring-1 ring-inset ring-info/25"
                            onClick={() => {
                              setEditUserRow(r)
                              setEditUser({
                                office: r.office,
                                status: r.status,
                                firstName: r.firstName || "",
                                middleName: r.middleName || "",
                                lastName: r.lastName || "",
                                username: r.username,
                              })
                              setEditUserError(null)
                            }}
                          >
                            Edit
                          </button>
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
                            onClick={() => setMoveUserRow(r)}
                          >
                            <ArrowRightLeft className="size-3.5 mr-1" />
                            Move to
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

      {isNewUserModalOpen ? (() => {
        const suggestedUsername = `${newUser.firstName.trim().charAt(0)}${newUser.lastName.trim()}`.toLowerCase().replace(/[^a-z0-9]/g, "")
        const passwordsMatch = newUser.password.length > 0 && newUser.password === newUser.confirmPassword
        const canSubmit =
          Boolean(newUser.office.trim() && newUser.firstName.trim() && newUser.lastName.trim() && newUser.username.trim()) && passwordsMatch
        return (
          <FormModal
            title="New End User"
            subtitle="Create an account for a department staff member."
            icon={<UserPlus className="size-5" />}
            size="lg"
            onClose={() => setIsNewUserOpen(false)}
            onSubmit={submitNewUser}
            footer={
              <>
                <button type="button" onClick={() => setIsNewUserOpen(false)} className={FORM_BTN_OUTLINE}>
                  Cancel
                </button>
                <button type="submit" disabled={!canSubmit} className={FORM_BTN_PRIMARY}>
                  <UserPlus className="size-4" />
                  Create Account
                </button>
              </>
            }
          >
            <FormError message={newUserError} />

            <FormSection title="Personal information">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="First Name" htmlFor="euFirstName" required>
                  <input
                    id="euFirstName"
                    autoFocus
                    value={newUser.firstName}
                    onChange={(e) => setNewUser((p) => ({ ...p, firstName: e.target.value }))}
                    placeholder="Juan"
                    className={FORM_INPUT}
                  />
                </Field>
                <Field label="Middle Name" htmlFor="euMiddleName">
                  <input
                    id="euMiddleName"
                    value={newUser.middleName}
                    onChange={(e) => setNewUser((p) => ({ ...p, middleName: e.target.value }))}
                    placeholder="Santos"
                    className={FORM_INPUT}
                  />
                </Field>
                <Field label="Last Name" htmlFor="euLastName" required>
                  <input
                    id="euLastName"
                    value={newUser.lastName}
                    onChange={(e) => setNewUser((p) => ({ ...p, lastName: e.target.value }))}
                    placeholder="Dela Cruz"
                    className={FORM_INPUT}
                  />
                </Field>
              </div>
            </FormSection>

            <FormSection title="Account">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Office" htmlFor="euOffice" required>
                  <select
                    id="euOffice"
                    value={newUser.office}
                    onChange={(e) => setNewUser((p) => ({ ...p, office: e.target.value }))}
                    className={`${FORM_INPUT} px-2 ${newUser.office ? "" : "text-muted-foreground"}`}
                  >
                    <option value="">Select an office…</option>
                    {officeOptions.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Username"
                  htmlFor="euUsername"
                  required
                  hint={
                    suggestedUsername && !newUser.username ? (
                      <button
                        type="button"
                        onClick={() => setNewUser((p) => ({ ...p, username: suggestedUsername }))}
                        className="font-medium text-primary hover:underline"
                      >
                        Use suggested: {suggestedUsername}
                      </button>
                    ) : (
                      "Used to sign in. Letters and numbers only are recommended."
                    )
                  }
                >
                  <div className="relative">
                    <AtSign className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="euUsername"
                      autoComplete="off"
                      value={newUser.username}
                      onChange={(e) => setNewUser((p) => ({ ...p, username: e.target.value.replace(/\s+/g, "") }))}
                      placeholder="jdelacruz"
                      className={`${FORM_INPUT} pl-9`}
                    />
                  </div>
                </Field>
                <Field label="Password" htmlFor="euPassword" required hint="Share this temporary password with the user securely.">
                  <PasswordInput id="euPassword" value={newUser.password} onChange={(v) => setNewUser((p) => ({ ...p, password: v }))} placeholder="••••••••" />
                </Field>
                <Field label="Confirm Password" htmlFor="euConfirmPassword" required>
                  <PasswordInput
                    id="euConfirmPassword"
                    value={newUser.confirmPassword}
                    onChange={(v) => setNewUser((p) => ({ ...p, confirmPassword: v }))}
                    matchWith={newUser.password}
                    placeholder="••••••••"
                  />
                </Field>
              </div>
            </FormSection>
          </FormModal>
        )
      })() : null}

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
                  onClick={() => resetPasswordUser && resetPassword(resetPasswordUser)}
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

      {isEditUserModalOpen ? (
        <FormModal
          title="Edit End User"
          subtitle={editUser ? `@${editUser.username}` : undefined}
          icon={<UserPen className="size-5" />}
          size="lg"
          onClose={() => {
            setEditUserRow(null)
            setEditUser(null)
          }}
          onSubmit={submitEditUser}
          footer={
            <>
              <button
                type="button"
                onClick={() => {
                  setEditUserRow(null)
                  setEditUser(null)
                }}
                className={FORM_BTN_OUTLINE}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!editUser?.firstName?.trim() || !editUser?.lastName?.trim() || !editUser?.office || !editUser?.username?.trim()}
                className={FORM_BTN_PRIMARY}
              >
                Save Changes
              </button>
            </>
          }
        >
          <FormError message={editUserError} />

          <FormSection title="Personal information">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="First Name" htmlFor="euEditFirstName" required>
                <input
                  id="euEditFirstName"
                  value={editUser?.firstName || ""}
                  onChange={(e) => setEditUser((p) => (p ? { ...p, firstName: e.target.value } : p))}
                  className={FORM_INPUT}
                />
              </Field>
              <Field label="Middle Name" htmlFor="euEditMiddleName">
                <input
                  id="euEditMiddleName"
                  value={editUser?.middleName || ""}
                  onChange={(e) => setEditUser((p) => (p ? { ...p, middleName: e.target.value } : p))}
                  className={FORM_INPUT}
                />
              </Field>
              <Field label="Last Name" htmlFor="euEditLastName" required>
                <input
                  id="euEditLastName"
                  value={editUser?.lastName || ""}
                  onChange={(e) => setEditUser((p) => (p ? { ...p, lastName: e.target.value } : p))}
                  className={FORM_INPUT}
                />
              </Field>
            </div>
          </FormSection>

          <FormSection title="Account">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Office" htmlFor="euEditOffice" required>
                <select
                  id="euEditOffice"
                  value={editUser?.office || ""}
                  onChange={(e) => setEditUser((p) => (p ? { ...p, office: e.target.value } : p))}
                  className={`${FORM_INPUT} px-2`}
                >
                  <option value="">Select an office…</option>
                  {officeOptions.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Username"
                htmlFor="euEditUsername"
                required
                hint={(() => {
                  const suggested = `${(editUser?.firstName || "").trim().charAt(0)}${(editUser?.lastName || "").trim()}`
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, "")
                  return suggested && suggested !== (editUser?.username || "") ? (
                    <button
                      type="button"
                      onClick={() => setEditUser((p) => (p ? { ...p, username: suggested } : p))}
                      className="font-medium text-primary hover:underline"
                    >
                      Use suggested: {suggested}
                    </button>
                  ) : (
                    "Used to sign in. Letters and numbers only are recommended."
                  )
                })()}
              >
                <div className="relative">
                  <AtSign className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="euEditUsername"
                    autoComplete="off"
                    value={editUser?.username || ""}
                    onChange={(e) => setEditUser((p) => (p ? { ...p, username: e.target.value.replace(/\s+/g, "") } : p))}
                    className={`${FORM_INPUT} pl-9`}
                  />
                </div>
              </Field>
              <Field label="Status" className="sm:col-span-2" hint="Archived accounts can no longer sign in.">
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account status">
                  {(["active", "archived"] as const).map((s) => {
                    const selected = (editUser?.status || "active") === s
                    return (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setEditUser((p) => (p ? { ...p, status: s as UserStatus } : p))}
                        className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                          selected
                            ? s === "active"
                              ? "border-success/40 bg-success/5 ring-1 ring-success/20"
                              : "border-border bg-muted ring-1 ring-border"
                            : "border-border hover:bg-muted/40"
                        }`}
                      >
                        <span className={`size-2 rounded-full ${s === "active" ? "bg-success" : "bg-muted-foreground/60"}`} />
                        <span className="font-medium capitalize text-foreground">{s}</span>
                      </button>
                    )
                  })}
                </div>
              </Field>
            </div>
          </FormSection>
        </FormModal>
      ) : null}

      {moveUserRow ? (
        <MoveUserModal
          user={moveUserRow}
          from="enduser"
          onClose={() => setMoveUserRow(null)}
          onMoved={() => {
            setMoveUserRow(null)
            fetchUsers()
          }}
        />
      ) : null}

      <BulkDeleteModal
        open={bulkDeleteOpen}
        count={selection.count}
        noun="user account"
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
              <div className="text-sm font-semibold text-foreground">Delete End User Account</div>
            </div>
            <div className="px-4 py-4 text-sm text-foreground/80">
              Are you sure you want to permanently delete user account <span className="font-semibold">"{deleteConfirmUser.fullName}" (@{deleteConfirmUser.username})</span>? This user will no longer be able to log in.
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
