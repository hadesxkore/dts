/** Shared class names for admin form modals. */

export const FORM_INPUT =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-xs transition placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60"

export const FORM_BTN_PRIMARY =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"

export const FORM_BTN_OUTLINE =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-input bg-card px-4 text-sm font-medium text-foreground shadow-xs transition hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none"

export const DURATION_PRESETS: Array<{ label: string; value: string; unit: "minutes" | "hours" | "days" }> = [
  { label: "30 min", value: "30", unit: "minutes" },
  { label: "1 hr", value: "1", unit: "hours" },
  { label: "4 hrs", value: "4", unit: "hours" },
  { label: "8 hrs", value: "8", unit: "hours" },
  { label: "1 day", value: "1", unit: "days" },
  { label: "3 days", value: "3", unit: "days" },
]
