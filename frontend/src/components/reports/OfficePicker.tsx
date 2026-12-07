import { useEffect, useMemo, useRef, useState } from "react"
import { Building2, Check, ChevronDown, LoaderCircle, Search, X } from "lucide-react"
import { acronymsFrom, toOfficeAcronym } from "../../utils/officeAcronym"
import { REPORT_INPUT } from "./reportUtils"

export type OfficeOption = { name: string; description: string; type: string; archived: boolean }

/** Dropdown with search and checkboxes; no selection = all offices. */
export default function OfficePicker({
  options,
  filtered,
  loading,
  selected,
  onToggle,
  onChange,
  search,
  onSearch,
}: {
  options: OfficeOption[]
  filtered: OfficeOption[]
  loading: boolean
  selected: string[]
  onToggle: (name: string) => void
  onChange: (names: string[]) => void
  search: string
  onSearch: (v: string) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // Offices are shown by acronym (from the office's description, else derived
  // from its name); the full name is the hover text.
  const acronyms = useMemo(() => acronymsFrom(options), [options])
  const acronymOf = (name: string) => acronyms[name] || toOfficeAcronym(name) || name

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const label =
    selected.length === 0
      ? "All offices"
      : selected.length <= 2
        ? selected.map(acronymOf).join(", ")
        : `${selected.length} offices selected`

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-10 w-full items-center gap-2 rounded-lg border bg-card px-3 text-left text-sm shadow-xs transition ${
          open ? "border-primary ring-2 ring-primary/20" : "border-input hover:border-primary/40"
        }`}
      >
        <Building2 className="size-4 shrink-0 text-muted-foreground" />
        <span className={`min-w-0 flex-1 truncate ${selected.length ? "font-medium text-foreground" : "text-foreground/80"}`}>{label}</span>
        {selected.length ? (
          <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-semibold tabular-nums text-primary">{selected.length}</span>
        ) : null}
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {selected.length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {selected.slice(0, 6).map((n) => (
            <span key={n} className="inline-flex h-6 items-center gap-1 rounded-full bg-primary/10 pl-2 pr-0.5 text-[11px] font-medium text-primary" title={n}>
              {acronymOf(n)}
              <button type="button" onClick={() => onToggle(n)} className="inline-flex size-5 items-center justify-center rounded-full hover:bg-primary/15" aria-label={`Remove ${n}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
          {selected.length > 6 ? <span className="self-center text-[11px] text-muted-foreground">+{selected.length - 6} more</span> : null}
          <button type="button" onClick={() => onChange([])} className="ml-1 self-center text-[11px] font-medium text-muted-foreground hover:text-destructive">
            Clear
          </button>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-muted-foreground">All {options.length || ""} offices are included.</p>
      )}

      {open ? (
        <div className="absolute right-0 z-30 mt-2 w-full min-w-[300px] overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                autoFocus
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="Search offices…"
                className={`${REPORT_INPUT} w-full pl-8`}
                aria-label="Search offices"
              />
            </div>
          </div>
          <div className="flex items-center justify-between px-3 py-1.5 text-[11px]">
            <span className="text-muted-foreground">{selected.length ? `${selected.length} selected` : "None selected = all offices"}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChange(Array.from(new Set([...selected, ...filtered.map((o) => o.name)])))}
                className="font-semibold text-primary hover:underline"
              >
                Select {search.trim() ? "shown" : "all"}
              </button>
              <button type="button" onClick={() => onChange([])} className="font-medium text-muted-foreground hover:text-foreground hover:underline">
                Clear
              </button>
            </div>
          </div>
          <ul role="listbox" aria-multiselectable="true" className="max-h-72 overflow-y-auto border-t border-border py-1">
            {loading ? (
              <li className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" />
                Loading offices…
              </li>
            ) : filtered.length === 0 ? (
              <li className="py-6 text-center text-xs text-muted-foreground">No offices found.</li>
            ) : (
              filtered.map((o) => {
                const checked = selected.includes(o.name)
                return (
                  <li key={o.name} role="option" aria-selected={checked}>
                    <button
                      type="button"
                      title={o.name}
                      onClick={() => onToggle(o.name)}
                      className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition ${checked ? "bg-primary/5" : "hover:bg-muted/50"}`}
                    >
                      <span
                        className={`inline-flex size-4 shrink-0 items-center justify-center rounded border ${
                          checked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card"
                        }`}
                      >
                        {checked ? <Check className="size-3" /> : null}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{acronymOf(o.name)}</span>
                      {o.archived ? <span className="rounded bg-muted px-1.5 text-[10px] text-muted-foreground">Archived</span> : null}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
