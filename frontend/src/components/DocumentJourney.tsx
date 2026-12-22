import { useEffect, useState } from "react"
import { Check, ChevronRight, CircleDashed, X } from "lucide-react"
import { formatDuration, type Journey, type JourneyStop } from "@/lib/documentJourney"

/**
 * Progress tracker: the offices a request has been with, in order, ending with
 * where it is now and how long it has been there.
 */

const fmt = (ms: number) =>
  ms
    ? new Date(ms).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : "—"

function stopTitle(stop: JourneyStop) {
  return [
    `Sent: ${fmt(stop.arrivedAt)}`,
    `Received: ${stop.receivedAt ? fmt(stop.receivedAt) : "not yet"}`,
    stop.leftAt ? `Left: ${fmt(stop.leftAt)}` : "Still here",
  ].join("\n")
}

function Arrow() {
  return <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />
}

export default function DocumentJourney({
  journey,
  requesterLabel,
}: {
  journey: Journey
  /** How to name the requesting office, e.g. "Your office" for the end user. */
  requesterLabel?: string
}) {
  // Ticks every minute so "Here for ..." stays current while the window is open.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(id)
  }, [])
  const { stops, end, current } = journey
  const nameOf = (s: JourneyStop) => (s.isRequester && requesterLabel ? requesterLabel : s.office)

  return (
    <div className="rounded-lg border border-border bg-card px-3 py-3" aria-label="Progress tracker">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
        {stops.map((stop, i) => {
          const isCurrent = stop === current
          const waitingReceipt = isCurrent && !stop.receivedAt
          const timeThere = stop.leftAt
            ? formatDuration(stop.leftAt - stop.arrivedAt)
            : formatDuration(now - (stop.receivedAt || stop.arrivedAt))

          return (
            <li key={`${stop.office}-${i}`} className="flex min-w-0 max-w-full items-center gap-1.5">
              {i > 0 && <Arrow />}
              <div
                title={stopTitle(stop)}
                className={`flex min-w-0 items-center gap-2 rounded-md border px-2.5 py-1.5 ${isCurrent
                  ? waitingReceipt
                    ? "border-warning/50 bg-warning/10"
                    : "border-primary/40 bg-primary/8 ring-2 ring-primary/15"
                  : "border-border bg-muted/40"
                  }`}
              >
                <span
                  className={`inline-flex size-4 shrink-0 items-center justify-center rounded-full ${isCurrent
                    ? waitingReceipt
                      ? "bg-warning text-warning-foreground"
                      : "bg-primary text-white"
                    : "bg-success/15 text-success"
                    }`}
                  aria-hidden
                >
                  {isCurrent ? <span className="size-1.5 rounded-full bg-current" /> : <Check className="size-2.5" strokeWidth={3} />}
                </span>
                <span className="flex min-w-0 flex-col break-words leading-tight">
                  <span className={`text-xs ${isCurrent ? "font-semibold text-foreground" : "font-medium text-foreground/80"}`}>
                    {nameOf(stop)}
                    {stop.purpose && <span className="font-normal text-muted-foreground"> · {stop.purpose}</span>}
                  </span>
                  <span className={`text-[10px] ${waitingReceipt ? "font-medium text-warning" : "text-muted-foreground"}`}>
                    {isCurrent
                      ? waitingReceipt
                        ? `Sent ${timeThere} ago · not yet received`
                        : `Here for ${timeThere}`
                      : timeThere}
                  </span>
                </span>
              </div>
            </li>
          )
        })}

        <li className="flex items-center gap-1.5">
          <Arrow />
          {end?.kind === "completed" ? (
            <div className="flex items-center gap-2 rounded-md border border-success/40 bg-success/10 px-2.5 py-1.5" title={`Completed: ${fmt(end.at)}`}>
              <span className="inline-flex size-4 items-center justify-center rounded-full bg-success text-white" aria-hidden>
                <Check className="size-2.5" strokeWidth={3} />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-xs font-semibold text-success">Completed</span>
                <span className="text-[10px] text-muted-foreground">{fmt(end.at)}</span>
              </span>
            </div>
          ) : end?.kind === "discontinued" ? (
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted px-2.5 py-1.5" title={`Discontinued: ${fmt(end.at)}`}>
              <span className="inline-flex size-4 items-center justify-center rounded-full bg-muted-foreground/70 text-white" aria-hidden>
                <X className="size-2.5" strokeWidth={3} />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-xs font-semibold text-muted-foreground">Discontinued</span>
                <span className="text-[10px] text-muted-foreground">{fmt(end.at)}</span>
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 rounded-md border border-dashed border-border px-2.5 py-1.5 text-xs text-muted-foreground">
              <CircleDashed className="size-3.5" aria-hidden />
              Completed
            </div>
          )}
        </li>
      </ol>
    </div>
  )
}
