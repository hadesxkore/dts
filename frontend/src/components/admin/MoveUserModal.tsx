import { useEffect, useMemo, useState, type FormEvent } from "react"
import { ArrowRightLeft, Building2, Check, Search, ShoppingCart, Users } from "lucide-react"
import { Field, FormError, FormModal } from "./FormModal"
import { FORM_BTN_OUTLINE, FORM_BTN_PRIMARY, FORM_INPUT } from "./formStyles"
import { acronymsFrom, toOfficeAcronym } from "../../utils/officeAcronym"
import { toast } from "../../lib/toast"

export type UserList = "enduser" | "procurement"

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

/** Each tab, where its users live, and where its office list comes from. */
const LISTS: Record<UserList, { label: string; hint: string; users: string; source: string; key: string; icon: typeof Users }> = {
  enduser: { label: "End Users", hint: "Department List offices", users: "endusers", source: "departments", key: "departments", icon: Users },
  procurement: { label: "Procurement Users", hint: "Offices tab offices", users: "procurementusers", source: "offices", key: "offices", icon: ShoppingCart },
}

type OfficeOption = { name: string; acronym: string }

/**
 * "Move to" dialog: pick the tab (End Users / Procurement Users), then the office
 * inside that tab. Moving across tabs keeps the account's username and password.
 */
export function MoveUserModal({
  user,
  from,
  onClose,
  onMoved,
}: {
  user: { id: string; fullName: string; username: string; office: string }
  from: UserList
  onClose: () => void
  onMoved: () => void
}) {
  const [to, setTo] = useState<UserList>(from)
  const [office, setOffice] = useState(user.office)
  const [query, setQuery] = useState("")
  const [options, setOptions] = useState<Record<UserList, OfficeOption[] | null>>({ enduser: null, procurement: null })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Load the office list of the selected tab (once per tab).
  useEffect(() => {
    if (options[to]) return
    let cancelled = false
    ;(async () => {
      try {
        const token = localStorage.getItem("token")
        const res = await fetch(`${API_URL}/${LISTS[to].source}`, { headers: { Authorization: `Bearer ${token}` } })
        const data = await res.json().catch(() => null)
        const records = Array.isArray(data?.[LISTS[to].key]) ? data[LISTS[to].key] : []
        const acronyms = acronymsFrom(records)
        const names: string[] = Array.from(
          new Set<string>(
            records
              .filter((r: { status?: string }) => r?.status !== "archived")
              .map((r: { name?: unknown }) => String(r?.name ?? "").trim())
              .filter(Boolean),
          ),
        ).sort((a, b) => a.localeCompare(b))
        if (!cancelled) {
          setOptions((p) => ({ ...p, [to]: names.map((name) => ({ name, acronym: acronyms[name] || toOfficeAcronym(name) })) }))
        }
      } catch {
        if (!cancelled) setOptions((p) => ({ ...p, [to]: [] }))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [to, options])

  const list = options[to]
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!list) return []
    return q ? list.filter((o) => o.name.toLowerCase().includes(q) || o.acronym.toLowerCase().includes(q)) : list
  }, [list, query])

  const unchanged = to === from && office.trim().toLowerCase() === user.office.trim().toLowerCase()
  const officeValid = Boolean(list?.some((o) => o.name === office))

  function pickList(next: UserList) {
    setTo(next)
    setQuery("")
    setError(null)
    // Keep the same office when it exists in the other tab; otherwise make them choose.
    setOffice(next === from ? user.office : "")
  }

  // Once the other tab's offices load, preselect the user's office if it exists there.
  useEffect(() => {
    if (office || !list) return
    const match = list.find((o) => o.name.toLowerCase() === user.office.trim().toLowerCase())
    if (match) setOffice(match.name)
  }, [list, office, user.office])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || unchanged || !officeValid) return
    setBusy(true)
    setError(null)
    try {
      const token = localStorage.getItem("token")
      const res = await fetch(`${API_URL}/${LISTS[from].users}/${user.id}/move`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ to, office }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.message || "Failed to move user")
        return
      }
      toast.success(`${user.fullName} moved to ${LISTS[to].label} › ${toOfficeAcronym(office) || office}.`)
      onMoved()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to move user")
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormModal
      title="Move to"
      subtitle={`${user.fullName} (@${user.username})`}
      icon={<ArrowRightLeft className="size-5" />}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className={FORM_BTN_OUTLINE} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={FORM_BTN_PRIMARY} disabled={busy || unchanged || !officeValid}>
            <ArrowRightLeft className="size-4" />
            {busy ? "Moving..." : "Move"}
          </button>
        </>
      }
    >
      <FormError message={error} />

      <Field label="Tab" required>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Target tab">
          {(Object.keys(LISTS) as UserList[]).map((k) => {
            const Icon = LISTS[k].icon
            const selected = to === k
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => pickList(k)}
                className={`flex items-center gap-2.5 rounded-lg border p-3 text-left transition ${
                  selected ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border hover:bg-muted/50"
                }`}
              >
                <span
                  className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md ${
                    selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">{LISTS[k].label}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {k === from ? "Current tab" : LISTS[k].hint}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </Field>

      <Field
        label="Office"
        required
        hint={
          to !== from
            ? `The account moves to ${LISTS[to].label} and keeps its username and password.`
            : "Currently in: " + user.office
        }
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label="Search offices"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search offices or acronym..."
            className={`${FORM_INPUT} pl-9`}
          />
        </div>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-border" role="listbox" aria-label="Offices">
          {!list ? (
            <div className="px-3 py-6 text-center text-sm text-muted-foreground">Loading offices…</div>
          ) : visible.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-muted-foreground">No offices found.</div>
          ) : (
            visible.map((o) => {
              const selected = o.name === office
              const current = to === from && o.name.toLowerCase() === user.office.trim().toLowerCase()
              return (
                <button
                  key={o.name}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => setOffice(o.name)}
                  className={`flex w-full items-center gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 transition ${
                    selected ? "bg-primary/8" : "hover:bg-muted/50"
                  }`}
                >
                  <Building2 className={`size-4 shrink-0 ${selected ? "text-primary" : "text-muted-foreground"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{o.acronym}</span>
                      {current ? (
                        <span className="rounded bg-muted px-1.5 text-[10px] font-medium text-muted-foreground">Current</span>
                      ) : null}
                    </span>
                    <span className="block truncate text-[11px] uppercase text-muted-foreground" title={o.name}>
                      {o.name}
                    </span>
                  </span>
                  {selected ? <Check className="size-4 shrink-0 text-primary" /> : null}
                </button>
              )
            })
          )}
        </div>
      </Field>
    </FormModal>
  )
}
