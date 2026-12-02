import { useMemo, useState } from "react"
import { ChevronLeft, ChevronRight, Folder, FolderOpen, Search, Users } from "lucide-react"
import { toOfficeAcronym } from "../../utils/officeAcronym"

/** "All Offices › Office name" trail shown above a folder's contents. */
export function FolderBreadcrumb({
  rootLabel = "All Offices",
  current,
  onBack,
}: {
  rootLabel?: string
  current: string
  onBack: () => void
}) {
  return (
    <nav aria-label="Office folders" className="flex min-w-0 items-center gap-1.5 text-sm">
      {current ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
          aria-label={`Back to ${rootLabel.toLowerCase()}`}
          title={`Back to ${rootLabel.toLowerCase()}`}
        >
          <ChevronLeft className="size-4" />
        </button>
      ) : null}
      <button
        type="button"
        onClick={onBack}
        className={`inline-flex items-center gap-1.5 rounded px-1 font-medium transition ${
          current ? "text-muted-foreground hover:text-foreground" : "text-foreground"
        }`}
      >
        <Folder className="size-4" />
        {rootLabel}
      </button>
      {current ? (
        <>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-foreground">
            <FolderOpen className="size-4 shrink-0 text-primary" />
            <span className="truncate">{current}</span>
          </span>
        </>
      ) : null}
    </nav>
  )
}

/** Searchable grid of folder cards, one per office, with an item count on each. */
export function OfficeFolderGrid({
  offices,
  acronyms,
  counts,
  countsLoading,
  title = "Offices",
  subtitle,
  itemNoun = "user",
  onOpen,
}: {
  offices: string[]
  /** Acronym per office (from its description); falls back to a generated one. */
  acronyms?: Record<string, string>
  counts: Record<string, number>
  countsLoading?: boolean
  title?: string
  subtitle?: string
  itemNoun?: string
  onOpen: (office: string) => void
}) {
  const [query, setQuery] = useState("")
  const acronymOf = (o: string) => acronyms?.[o] || toOfficeAcronym(o) || o
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q
      ? offices.filter((o) => o.toLowerCase().includes(q) || acronymOf(o).toLowerCase().includes(q))
      : offices
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offices, acronyms, query])

  return (
    <div className="rounded-lg border border-border bg-card shadow-sm">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-semibold text-foreground">{title}</div>
          {subtitle ? <div className="text-xs text-muted-foreground">{subtitle}</div> : null}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            aria-label={`Search ${title.toLowerCase()}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${title.toLowerCase()}...`}
            className="h-9 w-full rounded-md border border-border bg-card pl-9 pr-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="px-4 py-12 text-center text-sm text-muted-foreground">
          {offices.length === 0 ? `No ${title.toLowerCase()} yet.` : `No ${title.toLowerCase()} match your search.`}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((o) => {
            const count = counts[o] ?? 0
            return (
              <button
                key={o}
                type="button"
                onClick={() => onOpen(o)}
                className="group flex items-center gap-3 rounded-lg border border-border bg-card p-3 text-left shadow-xs transition hover:border-primary/40 hover:bg-primary/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-warning/12 text-warning">
                  <Folder className="size-6 fill-warning/25 group-hover:hidden" />
                  <FolderOpen className="hidden size-6 fill-warning/25 group-hover:block" />
                </span>
                <span className="min-w-0 flex-1" title={o}>
                  <span className="block truncate text-base font-bold tracking-wide text-foreground">
                    {acronymOf(o)}
                  </span>
                  <span className="block truncate text-[11px] uppercase leading-tight text-muted-foreground">
                    {o}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Users className="size-3.5" />
                    {countsLoading && counts[o] === undefined ? "…" : `${count} ${itemNoun}${count === 1 ? "" : "s"}`}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground/50 transition group-hover:translate-x-0.5 group-hover:text-primary" />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
