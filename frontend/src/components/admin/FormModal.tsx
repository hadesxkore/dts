import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { CircleAlert, CircleCheck, CircleX, Eye, EyeOff, X } from "lucide-react"
import { DURATION_PRESETS, FORM_INPUT } from "./formStyles"

/* --------------------------------------------------------------- FormModal */

/**
 * Consistent dialog shell for admin create / edit forms:
 * icon + title + subtitle header, close (X / Escape / backdrop), scrollable
 * body, and a footer. The body is a <form>, so Enter submits.
 */
export function FormModal({
  title,
  subtitle,
  icon,
  onClose,
  onSubmit,
  children,
  footer,
  size = "md",
}: {
  title: string
  subtitle?: string
  icon?: ReactNode
  onClose: () => void
  onSubmit: (e: FormEvent) => void
  children: ReactNode
  footer: ReactNode
  size?: "sm" | "md" | "lg"
}) {
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const width = size === "sm" ? "max-w-md" : size === "lg" ? "max-w-3xl" : "max-w-lg"

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) onClose()
      }}
    >
      <form
        onSubmit={onSubmit}
        className={`flex max-h-[90vh] w-full ${width} flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {icon ? (
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span>
            ) : null}
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-foreground">{title}</h2>
              {subtitle ? <p className="truncate text-xs text-muted-foreground">{subtitle}</p> : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">{children}</div>
        <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/40 px-5 py-3">{footer}</div>
      </form>
    </div>
  )
}

/* ------------------------------------------------------------------ pieces */

export function FormSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
        {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

export function Field({
  label,
  htmlFor,
  required,
  hint,
  aside,
  className = "",
  children,
}: {
  label: string
  htmlFor?: string
  required?: boolean
  hint?: ReactNode
  aside?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-xs font-medium text-foreground/80">
          {label} {required ? <span className="text-destructive">*</span> : null}
        </label>
        {aside}
      </div>
      {children}
      {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  )
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </div>
  )
}

/** Password input with a show / hide toggle. Optional `matchWith` shows a ✓ / ✗ match indicator. */
export function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  matchWith,
  autoComplete = "new-password",
}: {
  id: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  matchWith?: string
  autoComplete?: string
}) {
  const [show, setShow] = useState(false)
  const showMatch = typeof matchWith === "string" && value.length > 0
  const matches = showMatch && value === matchWith
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={`${FORM_INPUT} ${showMatch ? "pr-16" : "pr-10"} ${showMatch && !matches ? "border-destructive/50" : ""}`}
      />
      <div className="absolute inset-y-0 right-2 flex items-center gap-1">
        {showMatch ? (
          matches ? (
            <CircleCheck className="size-4 text-success" aria-label="Passwords match" />
          ) : (
            <CircleX className="size-4 text-destructive" aria-label="Passwords do not match" />
          )
        ) : null}
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  )
}

/** Number + unit input with quick presets, used for task duration limits. */
export function DurationInput({
  id,
  value,
  unit,
  onValueChange,
  onUnitChange,
}: {
  id: string
  value: string
  unit: string
  onValueChange: (v: string) => void
  onUnitChange: (v: string) => void
}) {
  return (
    <div className="space-y-2">
      <div className="flex">
        <input
          id={id}
          type="number"
          min="1"
          step="any"
          placeholder="1"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          className={`${FORM_INPUT} rounded-r-none`}
          aria-label="Duration value"
        />
        <select
          value={unit}
          onChange={(e) => onUnitChange(e.target.value)}
          className={`${FORM_INPUT} -ml-px w-36 shrink-0 rounded-l-none px-2`}
          aria-label="Duration unit"
        >
          <option value="minutes">Minute(s)</option>
          <option value="hours">Hour(s)</option>
          <option value="days">Day(s)</option>
        </select>
      </div>
      <div className="flex flex-wrap gap-1">
        {DURATION_PRESETS.map((p) => {
          const active = value === p.value && unit === p.unit
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                onValueChange(p.value)
                onUnitChange(p.unit)
              }}
              className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-medium transition ${
                active ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:border-primary/40 hover:text-primary"
              }`}
            >
              {p.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
