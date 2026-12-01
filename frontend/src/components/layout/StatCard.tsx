import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type StatTone = "primary" | "success" | "warning" | "danger" | "info" | "neutral"

const toneChip: Record<StatTone, string> = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/12 text-warning",
  danger: "bg-destructive/10 text-destructive",
  info: "bg-info/10 text-info",
  neutral: "bg-muted text-muted-foreground",
}

type StatCardProps = {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: LucideIcon
  tone?: StatTone
  loading?: boolean
  /** Small tag next to the label, e.g. "Action needed". */
  flag?: ReactNode
}

export function StatCard({ label, value, hint, icon: Icon, tone = "neutral", loading, flag }: StatCardProps) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium text-muted-foreground">{label}</span>
          {flag && !loading ? (
            <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-medium", toneChip[tone])}>{flag}</span>
          ) : null}
        </div>
        {Icon ? (
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", toneChip[tone])}>
            <Icon className="size-4" />
          </span>
        ) : null}
      </div>
      <div>
        <div className="text-3xl font-semibold tabular-nums tracking-tight">
          {loading ? <span className="inline-block h-8 w-16 animate-pulse rounded-md bg-muted align-middle" /> : value}
        </div>
        {hint ? <div className="mt-1 text-xs text-muted-foreground">{hint}</div> : null}
      </div>
    </div>
  )
}
