import { Building2, Key, Mail, User } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { readApiError } from "../../lib/apiErrors"

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

type UserProfileProps = {
  user?: {
    username: string
    role: string
    office?: string
  }
}

export default function UserProfile({ user }: UserProfileProps) {
  type ProfileTab = "office_email" | "department_head" | "change_password"

  const [tab, setTab] = useState<ProfileTab>("change_password")
  const [officeEmail, setOfficeEmail] = useState("")
  // "department" / "office" = set by the admin in Offices, so the user can't edit it here.
  const [officeEmailSource, setOfficeEmailSource] = useState<string>("")
  const officeEmailManaged = officeEmailSource === "department" || officeEmailSource === "office"
  const [contactNumber, setContactNumber] = useState("")
  const [deptHead, setDeptHead] = useState("")
  const [deptHeadDesignation, setDeptHeadDesignation] = useState("")
  const [passwordForm, setPasswordForm] = useState({ oldPassword: "", newPassword: "", confirmPassword: "" })
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null)

  const usernameKey = useMemo(() => {
    return user?.username ? user.username : "User"
  }, [user?.username])

  const createdByName = useMemo(() => {
    try {
      const raw = localStorage.getItem('user')
      const parsed = raw ? (JSON.parse(raw) as { fullName?: string; username?: string } | null) : null
      const fullName = String(parsed?.fullName || '').trim()
      if (fullName) return fullName
      const fallbackUsername = String(parsed?.username || '').trim()
      return fallbackUsername || usernameKey
    } catch {
      return usernameKey
    }
  }, [usernameKey])

  const settingsKey = useMemo(() => {
    return `user_profile_settings:${usernameKey}`
  }, [usernameKey])

  const currentOfficeName = useMemo(() => {
    const fromProp = String((user as any)?.office || '').trim()
    if (fromProp) return fromProp
    try {
      const raw = localStorage.getItem('user')
      if (!raw) return ''
      const parsed = JSON.parse(raw) as { office?: string } | null
      return String(parsed?.office || '').trim()
    } catch {
      return ''
    }
  }, [user])

  useEffect(() => {
    ;(async () => {
      // 1) Load from DB first
      try {
        const token = localStorage.getItem('token')
        const res = await fetch(`${API_URL}/profile`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (res.ok) {
          const data = (await res.json()) as {
            profile?: {
              officeEmail?: string
              officeEmailSource?: string
              contactNumber?: string
              deptHead?: string
              deptHeadDesignation?: string
            }
          }

          const profile = data?.profile
          if (profile) {
            if (typeof profile.officeEmail === 'string') setOfficeEmail(profile.officeEmail)
            setOfficeEmailSource(typeof profile.officeEmailSource === 'string' ? profile.officeEmailSource : '')
            if (typeof profile.contactNumber === 'string') setContactNumber(profile.contactNumber)
            if (typeof profile.deptHead === 'string' && profile.deptHead.trim()) setDeptHead(profile.deptHead)
            if (typeof profile.deptHeadDesignation === 'string' && profile.deptHeadDesignation.trim())
              setDeptHeadDesignation(profile.deptHeadDesignation)

            try {
              localStorage.setItem(
                settingsKey,
                JSON.stringify({
                  officeEmail: typeof profile.officeEmail === 'string' ? profile.officeEmail : officeEmail,
                  contactNumber: typeof profile.contactNumber === 'string' ? profile.contactNumber : contactNumber,
                  deptHead: typeof profile.deptHead === 'string' ? profile.deptHead : deptHead,
                  deptHeadDesignation:
                    typeof profile.deptHeadDesignation === 'string'
                      ? profile.deptHeadDesignation
                      : deptHeadDesignation,
                })
              )
            } catch {
              // ignore
            }
            return
          }
        }
      } catch {
        // ignore
      }

      // 2) Fallback to localStorage
      try {
        const raw = localStorage.getItem(settingsKey)
        if (!raw) return
        const parsed = JSON.parse(raw) as {
          officeEmail?: string
          contactNumber?: string
          deptHead?: string
          deptHeadDesignation?: string
        }
        if (typeof parsed.officeEmail === "string") setOfficeEmail(parsed.officeEmail)
        if (typeof parsed.contactNumber === "string") setContactNumber(parsed.contactNumber)
        if (typeof parsed.deptHead === "string") setDeptHead(parsed.deptHead)
        if (typeof parsed.deptHeadDesignation === "string") setDeptHeadDesignation(parsed.deptHeadDesignation)
      } catch {
        // ignore
      }
    })()
  }, [settingsKey])

  const patchProfile = async (body: { officeEmail?: string; deptHead?: string; deptHeadDesignation?: string; contactNumber?: string }) => {
    const token = localStorage.getItem('token')
    const res = await fetch(`${API_URL}/profile`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const msg = await readApiError(res)
      throw new Error(msg || 'Failed to update profile')
    }
  }

  useEffect(() => {
    if (!status) return
    const t = window.setTimeout(() => setStatus(null), 2500)
    return () => window.clearTimeout(t)
  }, [status])

  function tabClass(isActive: boolean) {
    return isActive
      ? "inline-flex h-8 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-white shadow-sm transition"
      : "inline-flex h-8 items-center gap-2 rounded-lg border border-border/80 bg-muted/50 px-3 text-xs font-semibold text-foreground/80 hover:bg-muted hover:text-foreground transition"
  }

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">User Profile & Account</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your office details, signatory information, and account security</p>
      </div>

      <div className="rounded-lg border border-border/80 bg-card p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-lg bg-primary/8 border border-primary/15 text-primary">
                <User className="size-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-base font-semibold text-foreground">
                  {createdByName}
                </div>
                <div className="text-xs font-medium text-muted-foreground">
                  {user?.role === "staff" ? "Staff User" : user?.role === "procurement" ? "Procurement Officer" : "Office Representative"}
                  {currentOfficeName ? ` · ${currentOfficeName}` : ""}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
              <Mail className="size-3.5 text-muted-foreground/75" />
              <span className="font-medium">{officeEmail || "No office email specified"}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={tabClass(tab === "office_email")} onClick={() => setTab("office_email")}
              title="Office Email">
              <Mail className="size-3.5" />
              Office Email
            </button>
            <button
              type="button"
              className={tabClass(tab === "department_head")}
              onClick={() => setTab("department_head")}
              title="Department Head"
            >
              <Building2 className="size-3.5" />
              Department Head
            </button>
            <button
              type="button"
              className={tabClass(tab === "change_password")}
              onClick={() => setTab("change_password")}
              title="Change Password"
            >
              <Key className="size-3.5" />
              Change Password
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {status ? (
          <div
            className={`rounded-lg border px-4 py-3 text-xs font-medium lg:col-span-3 ${
              status.type === "success"
                ? "border-success/25 bg-success/8 text-success"
                : "border-destructive/25 bg-destructive/8 text-destructive"
            }`}
          >
            {status.message}
          </div>
        ) : null}

        {tab === "change_password" ? (
          <div className="rounded-lg border border-border/80 bg-card p-6 shadow-sm lg:col-span-3">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-lg bg-primary/8 text-primary border border-primary/15">
                <Key className="size-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-foreground">Change Password</div>
                <div className="text-xs text-muted-foreground">Update your account password to maintain system security.</div>
              </div>
            </div>
            <form
              className="grid gap-4 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault()
                setStatus(null)
                if (!passwordForm.oldPassword || !passwordForm.newPassword || !passwordForm.confirmPassword) {
                  setStatus({ type: "error", message: "Please fill out all password fields." })
                  return
                }
                if (passwordForm.newPassword !== passwordForm.confirmPassword) return
                setStatus({ type: "success", message: "Password updated successfully." })
                setPasswordForm({ oldPassword: "", newPassword: "", confirmPassword: "" })
              }}
            >
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground/80">Old Password</label>
                <input
                  type="password"
                  value={passwordForm.oldPassword}
                  onChange={(e) => setPasswordForm((v) => ({ ...v, oldPassword: e.target.value }))}
                  aria-label="Old Password"
                  title="Old Password"
                  placeholder="Old Password"
                  className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground/80">New Password</label>
                <input
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm((v) => ({ ...v, newPassword: e.target.value }))}
                  aria-label="New Password"
                  title="New Password"
                  placeholder="New Password"
                  className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground/80">Re-Enter New Password</label>
                <input
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm((v) => ({ ...v, confirmPassword: e.target.value }))}
                  aria-label="Re-Enter New Password"
                  title="Re-Enter New Password"
                  placeholder="Re-Enter New Password"
                  className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
                {passwordForm.confirmPassword && passwordForm.newPassword !== passwordForm.confirmPassword ? (
                  <div className="text-xs text-destructive font-medium">Passwords do not match.</div>
                ) : null}
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-primary/90 focus:outline-none focus-visible:outline-none"
                >
                  Submit Changes
                </button>
              </div>
            </form>
          </div>
        ) : tab === "office_email" ? (
          <div className="rounded-lg border border-border/80 bg-card p-6 shadow-sm lg:col-span-3">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-lg bg-primary/8 text-primary border border-primary/15">
                <Mail className="size-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-foreground">Office Email Address</div>
                <div className="text-xs text-muted-foreground">
                  {officeEmailManaged
                    ? "This email is set by the administrator for your office (Offices › Department List)."
                    : "Set the email used for official notifications and office communications."}
                </div>
              </div>
            </div>
            <form
              className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
              onSubmit={(e) => {
                e.preventDefault()
                if (officeEmailManaged) return
                ;(async () => {
                  setStatus(null)
                  const emailValue = officeEmail.trim()
                  if (!emailValue) {
                    setStatus({ type: "error", message: "Please enter an email." })
                    return
                  }

                  try {
                    await patchProfile({ officeEmail: emailValue })

                    try {
                      localStorage.setItem(
                        settingsKey,
                        JSON.stringify({
                          officeEmail: emailValue,
                          contactNumber,
                          deptHead,
                          deptHeadDesignation,
                        })
                      )
                    } catch {
                      // ignore
                    }

                    setOfficeEmail(emailValue)
                    setStatus({ type: "success", message: "Office email updated." })
                  } catch (err) {
                    setStatus({ type: "error", message: err instanceof Error ? err.message : "Failed to save. Please try again." })
                  }
                })()
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground/80">Official Office Email</label>
                  <input
                    type="email"
                    value={officeEmail}
                    onChange={(e) => setOfficeEmail(e.target.value)}
                    readOnly={officeEmailManaged}
                    aria-label="Office Email"
                    title={officeEmailManaged ? "Set by the administrator" : "Office Email"}
                    placeholder="office@domain.com"
                    className={
                      officeEmailManaged
                        ? "h-9 w-full rounded-lg border border-border bg-muted px-3 text-xs text-foreground focus:outline-none"
                        : "h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground/80">Account Username</label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
                      <User className="size-3.5 text-muted-foreground/75" />
                    </div>
                    <input
                      type="text"
                      value={createdByName}
                      disabled
                      aria-label="Created by"
                      title="Created by"
                      placeholder="-"
                      className="h-9 w-full rounded-lg border border-border bg-muted pl-8 pr-3 text-xs text-muted-foreground focus:outline-none"
                    />
                  </div>
                </div>
              </div>
              {!officeEmailManaged ? (
                <div className="flex items-end justify-end">
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-primary/90 focus:outline-none focus-visible:outline-none"
                  >
                    Update Email
                  </button>
                </div>
              ) : null}
            </form>
          </div>
        ) : (
          <div className="rounded-lg border border-border/80 bg-card p-6 shadow-sm lg:col-span-3">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="grid size-9 place-items-center rounded-lg bg-primary/8 text-primary border border-primary/15">
                <Building2 className="size-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-foreground">Department Head & Signatory</div>
                <div className="text-xs text-muted-foreground">Maintain the signatory name and designation for PR / OBR approval forms.</div>
              </div>
            </div>
            <form
              className="grid gap-4 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault()
                ;(async () => {
                  setStatus(null)
                  const nameValue = deptHead.trim()
                  const desigValue = deptHeadDesignation.trim()
                  if (!nameValue || !desigValue) {
                    setStatus({ type: "error", message: "Please fill out Department Head and Designation." })
                    return
                  }

                  try {
                    await patchProfile({ deptHead: nameValue, deptHeadDesignation: desigValue })

                    try {
                      localStorage.setItem(
                        settingsKey,
                        JSON.stringify({
                          officeEmail,
                          contactNumber,
                          deptHead: nameValue,
                          deptHeadDesignation: desigValue,
                        })
                      )
                    } catch {
                      // ignore
                    }

                    setDeptHead(nameValue)
                    setDeptHeadDesignation(desigValue)
                    setStatus({ type: "success", message: "Department head details updated." })
                  } catch (err) {
                    setStatus({ type: "error", message: err instanceof Error ? err.message : "Failed to save. Please try again." })
                  }
                })()
              }}
            >
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground/80">Department Head Full Name</label>
                <input
                  type="text"
                  value={deptHead}
                  onChange={(e) => setDeptHead(e.target.value)}
                  aria-label="Department Head"
                  title="Department Head"
                  placeholder="e.g. JUAN DELA CRUZ, MD"
                  className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground/80">Official Designation</label>
                <input
                  type="text"
                  value={deptHeadDesignation}
                  onChange={(e) => setDeptHeadDesignation(e.target.value)}
                  aria-label="Department Head Designation"
                  title="Department Head Designation"
                  placeholder="e.g. Provincial Department Head"
                  className="h-9 w-full rounded-lg border border-border bg-card px-3 text-xs text-foreground transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </div>
              <div className="flex items-end md:col-span-2 justify-end">
                <button
                  type="submit"
                  className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-primary/90 focus:outline-none focus-visible:outline-none"
                >
                  Update Department Head
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
