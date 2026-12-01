import { History } from "lucide-react"
import type { MouseEvent, ReactNode } from "react"

type HistoryButtonProps = {
  onClick: (e: MouseEvent<HTMLButtonElement>) => void
  /** Button text. Defaults to "History". */
  label?: string
  /** For rows with a dark/colored background (e.g. deadline-exceeded rows). */
  inverted?: boolean
  size?: "sm" | "md"
  icon?: ReactNode
  className?: string
  disabled?: boolean
}

/**
 * Consistent "History" action used in the Action column across Admin,
 * Procurement and End User document tables.
 */
export default function HistoryButton({
  onClick,
  label = "History",
  inverted = false,
  size = "md",
  icon,
  className = "",
  disabled = false,
}: HistoryButtonProps) {
  const height = size === "sm" ? "h-7" : "h-8"

  const base = inverted
    ? "border-white/40 bg-white/15 text-white hover:bg-white/25"
    : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
  const iconChip = inverted
    ? "bg-white/20 text-white"
    : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground"

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      className={`group inline-flex ${height} items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border pl-1.5 pr-2.5 text-xs font-semibold shadow-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50 ${base} ${className}`}
    >
      <span className={`inline-flex size-5 shrink-0 items-center justify-center rounded-md transition-colors ${iconChip}`}>
        {icon ?? <History className="size-3" />}
      </span>
      <span>{label}</span>
    </button>
  )
}
