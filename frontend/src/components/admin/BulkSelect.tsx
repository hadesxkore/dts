import { useEffect, useRef } from "react"
import { LoaderCircle, Trash2, TriangleAlert, X } from "lucide-react"

export function SelectCheckbox({
  checked,
  indeterminate = false,
  onChange,
  label,
  disabled,
}: {
  checked: boolean
  indeterminate?: boolean
  onChange: () => void
  label: string
  disabled?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      className="size-4 cursor-pointer rounded border-input accent-primary align-middle disabled:cursor-not-allowed disabled:opacity-50"
    />
  )
}

/** Bar shown above a table while rows are selected. */
export function BulkActionBar({
  count,
  total,
  noun,
  onSelectAll,
  onClear,
  onDelete,
  busy,
}: {
  count: number
  total: number
  noun: string
  onSelectAll: () => void
  onClear: () => void
  onDelete: () => void
  busy?: boolean
}) {
  if (count === 0) return null
  const allSelected = count >= total
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-primary/20 bg-primary/5 px-4 py-2 text-sm">
      <span className="font-medium text-foreground">
        {count} {noun}
        {count === 1 ? "" : "s"} selected
      </span>
      {!allSelected ? (
        <button
          type="button"
          onClick={onSelectAll}
          className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
        >
          Select all {total}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onClear}
        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <X className="size-3.5" />
        Clear selection
      </button>
      <button
        type="button"
        onClick={onDelete}
        disabled={busy}
        className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md bg-destructive px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Trash2 className="size-3.5" />
        {allSelected && total > 1 ? `Delete all (${count})` : `Delete selected (${count})`}
      </button>
    </div>
  )
}

/** Confirmation dialog for a bulk delete. */
export function BulkDeleteModal({
  open,
  count,
  noun,
  previewNames,
  warning,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean
  count: number
  noun: string
  previewNames?: string[]
  warning?: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, busy, onCancel])

  if (!open) return null
  const plural = `${noun}${count === 1 ? "" : "s"}`
  const shown = (previewNames ?? []).slice(0, 8)
  const more = (previewNames?.length ?? 0) - shown.length

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Delete ${plural}`}
      onMouseDown={(e) => {
        if (e.currentTarget === e.target && !busy) onCancel()
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <span className="inline-flex size-9 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <TriangleAlert className="size-4" />
          </span>
          <h2 className="text-base font-semibold text-foreground">
            Delete {count} {plural}
          </h2>
        </div>
        <div className="space-y-3 p-5 text-sm text-foreground/80">
          <p>
            Are you sure you want to permanently delete{" "}
            <span className="font-semibold text-foreground">
              {count} {plural}
            </span>
            ?
          </p>
          {shown.length > 0 ? (
            <ul className="max-h-40 list-disc space-y-0.5 overflow-auto pl-5 text-xs text-foreground/80">
              {shown.map((n, i) => (
                <li key={`${n}-${i}`}>{n}</li>
              ))}
              {more > 0 ? <li className="list-none text-muted-foreground">…and {more} more</li> : null}
            </ul>
          ) : null}
          <div className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {warning ?? "This action cannot be undone."}
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/40 px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="inline-flex h-9 items-center justify-center rounded-md border border-input bg-card px-4 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-destructive px-4 text-sm font-medium text-white shadow-xs transition hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            {busy ? "Deleting..." : `Delete ${count}`}
          </button>
        </div>
      </div>
    </div>
  )
}

