import type { ReactNode } from "react"
import { CalendarDays, CalendarPlus, CalendarRange, X } from "lucide-react"
import { MAX_MULTIPLE_DATES, REPORT_INPUT, addDays, formatDay, toDayKey, type DateMode, type DateSelection } from "./reportUtils"

/* ------------------------------------------------------------- components */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T
  onChange: (v: T) => void
  options: Array<{ value: T; label: string; icon?: ReactNode }>
  ariaLabel: string
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex flex-wrap rounded-lg border border-input bg-muted/50 p-0.5">
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.value)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition ${
              selected ? "bg-card text-primary shadow-xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {o.icon}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Single / range / multiple date picker with quick presets.
 * Controlled: the parent owns the DateSelection state.
 */
export function DateSelector({
  value,
  onChange,
  pendingDate,
  onPendingDateChange,
  onLimitReached,
}: {
  value: DateSelection
  onChange: (next: DateSelection) => void
  pendingDate: string
  onPendingDateChange: (v: string) => void
  onLimitReached?: (message: string) => void
}) {
  const today = toDayKey(new Date())
  const set = (patch: Partial<DateSelection>) => onChange({ ...value, ...patch })

  const applyPreset = (key: "today" | "yesterday" | "last7" | "thisMonth" | "lastMonth") => {
    const now = new Date()
    if (key === "today") return set({ mode: "single", singleDate: today })
    if (key === "yesterday") return set({ mode: "single", singleDate: toDayKey(addDays(now, -1)) })
    if (key === "last7") return set({ mode: "range", fromDate: toDayKey(addDays(now, -6)), toDate: today })
    if (key === "thisMonth") return set({ mode: "range", fromDate: toDayKey(new Date(now.getFullYear(), now.getMonth(), 1)), toDate: today })
    set({
      mode: "range",
      fromDate: toDayKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      toDate: toDayKey(new Date(now.getFullYear(), now.getMonth(), 0)),
    })
  }

  const addDate = () => {
    if (!pendingDate) return
    if (value.multiDates.includes(pendingDate)) return onLimitReached?.("That date is already selected.")
    if (value.multiDates.length >= MAX_MULTIPLE_DATES) return onLimitReached?.(`You can select up to ${MAX_MULTIPLE_DATES} dates.`)
    set({ multiDates: [...value.multiDates, pendingDate].sort() })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented<DateMode>
          ariaLabel="Date selection mode"
          value={value.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: "single", label: "Single date", icon: <CalendarDays className="size-3.5" /> },
            { value: "range", label: "Date range", icon: <CalendarRange className="size-3.5" /> },
            { value: "multiple", label: "Multiple dates", icon: <CalendarPlus className="size-3.5" /> },
          ]}
        />
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ["today", "Today"],
              ["yesterday", "Yesterday"],
              ["last7", "Last 7 days"],
              ["thisMonth", "This month"],
              ["lastMonth", "Last month"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(key)}
              className="inline-flex h-7 items-center rounded-full border border-border px-2.5 text-[11px] font-medium text-muted-foreground transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {value.mode === "single" ? (
        <label className="flex w-fit flex-col gap-1.5">
          <span className="text-xs font-medium text-foreground/80">Date</span>
          <input type="date" value={value.singleDate} max={today} onChange={(e) => set({ singleDate: e.target.value })} className={REPORT_INPUT} />
        </label>
      ) : value.mode === "range" ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-foreground/80">From</span>
            <input type="date" value={value.fromDate} max={value.toDate || today} onChange={(e) => set({ fromDate: e.target.value })} className={REPORT_INPUT} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-foreground/80">To</span>
            <input type="date" value={value.toDate} min={value.fromDate} max={today} onChange={(e) => set({ toDate: e.target.value })} className={REPORT_INPUT} />
          </label>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-foreground/80">
            Selected dates <span className="font-normal text-muted-foreground">({value.multiDates.length}/{MAX_MULTIPLE_DATES})</span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={pendingDate}
              max={today}
              onChange={(e) => onPendingDateChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  addDate()
                }
              }}
              className={REPORT_INPUT}
              aria-label="Date to add"
            />
            <button
              type="button"
              onClick={addDate}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60"
            >
              <CalendarPlus className="size-4" />
              Add date
            </button>
            {value.multiDates.length ? (
              <button type="button" onClick={() => set({ multiDates: [] })} className="text-xs font-medium text-muted-foreground hover:text-destructive">
                Clear all
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {value.multiDates.length === 0 ? (
              <span className="text-xs text-muted-foreground">No dates selected yet. Pick a date and click “Add date”.</span>
            ) : (
              value.multiDates.map((d) => (
                <span key={d} className="inline-flex h-7 items-center gap-1 rounded-full bg-primary/10 pl-2.5 pr-1 text-xs font-medium text-primary">
                  {formatDay(d, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                  <button
                    type="button"
                    onClick={() => set({ multiDates: value.multiDates.filter((x) => x !== d) })}
                    className="inline-flex size-5 items-center justify-center rounded-full hover:bg-primary/15"
                    aria-label={`Remove ${formatDay(d)}`}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
