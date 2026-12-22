import { useState } from "react"
import { CheckCircle2, ChevronDown, ChevronUp, ClipboardList, Inbox, PencilLine, Send, Undo2 } from "lucide-react"

/**
 * "Needs your action": the requests that are waiting on the logged-in end user's
 * office, with the button that moves each one forward. Items are listed oldest
 * first, so whatever has waited longest is at the top.
 */

export type ActionKind = "revision" | "transfer" | "receive" | "reprocess"

export type ActionItem = {
  key: string
  kind: ActionKind
  trackingNo: string
  purpose: string
  /** What happened, e.g. the reviewer's remark. */
  detail: string
  /** When it started waiting on this office (ms), 0 when unknown. */
  sinceMs: number
  actionLabel: string
  onAction: () => void
  busy?: boolean
}

const KIND_META: Record<ActionKind, { title: string; icon: typeof Inbox; tone: string; button: string }> = {
  revision: {
    title: "Returned for revision",
    icon: PencilLine,
    tone: "bg-destructive/10 text-destructive ring-destructive/20",
    button: "bg-destructive text-white hover:bg-destructive/90",
  },
  receive: {
    title: "Returned to your office",
    icon: Undo2,
    tone: "bg-warning/12 text-warning ring-warning/25",
    button: "bg-warning text-warning-foreground hover:bg-warning/90",
  },
  transfer: {
    title: "Approved by GSO, ready to transfer",
    icon: Send,
    tone: "bg-success/10 text-success ring-success/25",
    button: "bg-success text-white hover:bg-success/90",
  },
  reprocess: {
    title: "With your office, send it on",
    icon: Inbox,
    tone: "bg-primary/10 text-primary ring-primary/20",
    button: "bg-primary text-white hover:bg-primary/90",
  },
}

const VISIBLE_WHEN_COLLAPSED = 5

function formatWaiting(sinceMs: number, now = Date.now()): string {
  if (!sinceMs) return ""
  const mins = Math.max(0, Math.floor((now - sinceMs) / 60000))
  if (mins < 1) return "just now"
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? "" : "s"} ago`
}

export default function ActionNeededPanel({ items }: { items: ActionItem[] }) {
  const [open, setOpen] = useState(true)
  const [showAll, setShowAll] = useState(false)

  if (items.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-success/25 bg-success/8 px-4 py-2.5 text-xs font-medium text-success">
        <CheckCircle2 className="size-4 shrink-0" />
        You're all caught up. No request is waiting on your office.
      </div>
    )
  }

  const visible = showAll ? items : items.slice(0, VISIBLE_WHEN_COLLAPSED)
  const hidden = items.length - visible.length

  return (
    <section className="overflow-hidden rounded-lg border border-warning/30 bg-card shadow-xs" aria-label="Needs your action">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 bg-warning/8 px-4 py-3 text-left transition-colors hover:bg-warning/12"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2">
          <ClipboardList className="size-4 text-warning" />
          <span className="text-sm font-semibold text-foreground">Needs your action</span>
          <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-warning px-1.5 py-0.5 text-[10px] font-bold text-warning-foreground tabular-nums">
            {items.length}
          </span>
        </span>
        <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
          {open ? "Hide" : "Show"}
          {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </span>
      </button>

      {open && (
        <>
          <ul className="divide-y divide-border">
            {visible.map((item) => {
              const meta = KIND_META[item.kind]
              const Icon = meta.icon
              const waiting = formatWaiting(item.sinceMs)
              return (
                <li key={item.key} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                  <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${meta.tone}`}>
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-semibold text-foreground">{meta.title}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">#{item.trackingNo}</span>
                      {waiting && <span className="text-[11px] text-muted-foreground">· {waiting}</span>}
                    </div>
                    <p className="truncate text-xs text-muted-foreground" title={item.purpose}>
                      {item.purpose || "No purpose given"}
                    </p>
                    {item.detail && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-foreground/80" title={item.detail}>
                        {item.detail}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={item.onAction}
                    disabled={item.busy}
                    className={`inline-flex h-8 shrink-0 items-center justify-center rounded-md px-3.5 text-xs font-semibold shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${meta.button}`}
                  >
                    {item.busy ? "Working…" : item.actionLabel}
                  </button>
                </li>
              )
            })}
          </ul>
          {(hidden > 0 || showAll) && items.length > VISIBLE_WHEN_COLLAPSED && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="w-full border-t border-border px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-muted/50"
            >
              {showAll ? "Show fewer" : `Show all ${items.length}`}
            </button>
          )}
        </>
      )}
    </section>
  )
}
