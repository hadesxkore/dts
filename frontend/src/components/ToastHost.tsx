import { useEffect, useRef, useState } from "react"
import { toast as toastApi, type ToastVariant } from "../lib/toast"
import {
  isDesktopNotificationSupported,
  getNotificationPermission,
  requestNotificationPermission,
} from "../lib/desktopNotification"
import { Bell, ChevronDown, ChevronUp, CircleAlert, CircleCheck, TriangleAlert, Undo2, X } from "lucide-react"

type ToastItem = {
  id: string
  title: string
  message: string
  trackingNo: string
  details: string[]
  variant: ToastVariant
  isReturned: boolean
  createdAt: number
  /** Total auto-dismiss duration; 0 = stays until dismissed. */
  durationMs: number
  remainingMs: number
  isDismissing?: boolean
}

const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 4000,
  info: 6000,
  warning: 8000,
  error: 10000,
}

const MAX_ITEMS = 10
const TICK_MS = 200

function uid() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000)
  if (diffSec < 10) return "Just now"
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  return `${Math.floor(diffMin / 60)}h ago`
}

/**
 * Turns raw socket messages such as
 *   "📄 For Review: #20261125-121552-82656: New request submitted by X • purpose"
 * into { title: "For Review", trackingNo, message, details }.
 */
function parseMessage(rawTitle: string | undefined, rawMessage: string) {
  const stripEmoji = (s: string) => s.replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}️‍\s]+/u, "").trim()

  const [head, ...rest] = String(rawMessage || "").split(/\s*•\s*/)
  let text = stripEmoji(head || "")
  let title = rawTitle ? stripEmoji(rawTitle) : ""
  let trackingNo = ""

  // "Title: rest" (short title made of words, as sent by the notification sockets)
  if (!title) {
    const m = text.match(/^([A-Za-z][A-Za-z '’/&-]{1,40}):\s+(.+)$/s)
    if (m) {
      title = m[1].trim()
      text = m[2].trim()
    }
  }
  // "#TRACKING: rest" or "#TRACKING rest"
  const t = text.match(/^#?([A-Za-z0-9]{6,}-[A-Za-z0-9-]+)[:\s-]+(.+)$/s)
  if (t) {
    trackingNo = t[1]
    text = t[2].trim()
  } else {
    // "... Tracking No: 20261125-121552-82656" -> chip, removed from the sentence
    const labelled = text.match(/[ ]*Tracking[ ]*No[.]?[ ]*:?[ ]*#?([A-Za-z0-9]{6,}-[A-Za-z0-9-]+)[.]?/i)
    const inline = text.match(/#([A-Za-z0-9]{6,}-[A-Za-z0-9-]+)/)
    if (labelled) {
      trackingNo = labelled[1]
      text = text.replace(labelled[0], "").trim()
    } else if (inline) trackingNo = inline[1]
  }

  return { title, trackingNo, message: text, details: rest.map((s) => s.trim()).filter(Boolean) }
}

const VARIANT_STYLE: Record<ToastVariant, { accent: string; iconWrap: string; bar: string }> = {
  success: { accent: "bg-success", iconWrap: "bg-success/12 text-success", bar: "bg-success" },
  error: { accent: "bg-destructive", iconWrap: "bg-destructive/12 text-destructive", bar: "bg-destructive" },
  warning: { accent: "bg-warning", iconWrap: "bg-warning/15 text-warning", bar: "bg-warning" },
  info: { accent: "bg-primary", iconWrap: "bg-primary/12 text-primary", bar: "bg-primary" },
}

export default function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([])
  const [isHovered, setIsHovered] = useState(false)
  const [pinnedOpen, setPinnedOpen] = useState(false)
  const dedupRef = useRef<Map<string, number>>(new Map())
  const hoveredRef = useRef(false)

  useEffect(() => {
    hoveredRef.current = isHovered
  }, [isHovered])

  function triggerDismiss(id: string) {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, isDismissing: true } : item)))
    setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== id)), 220)
  }

  function clearAll() {
    setPinnedOpen(false)
    setItems((prev) => prev.map((item) => ({ ...item, isDismissing: true })))
    setTimeout(() => setItems([]), 220)
  }

  /* ---------- auto-dismiss timer (paused while hovered) + relative times ---------- */
  useEffect(() => {
    if (items.length === 0) return
    const interval = setInterval(() => {
      setItems((prev) => {
        let changed = false
        const next = prev.map((it) => {
          if (it.isDismissing || it.durationMs === 0 || hoveredRef.current) return it
          changed = true
          return { ...it, remainingMs: Math.max(0, it.remainingMs - TICK_MS) }
        })
        const expired = next.filter((it) => !it.isDismissing && it.durationMs > 0 && it.remainingMs <= 0)
        if (expired.length) {
          const ids = new Set(expired.map((e) => e.id))
          setTimeout(() => setItems((cur) => cur.filter((x) => !ids.has(x.id))), 220)
          return next.map((it) => (ids.has(it.id) ? { ...it, isDismissing: true } : it))
        }
        // Re-render occasionally anyway so "Xm ago" stays fresh.
        return changed ? next : [...next]
      })
    }, TICK_MS)
    return () => clearInterval(interval)
  }, [items.length])

  /* ---------- browser notification permission prompt ---------- */
  useEffect(() => {
    if (isDesktopNotificationSupported() && getNotificationPermission() === "default") {
      void requestNotificationPermission()
      const triggerNativePrompt = () => {
        if (getNotificationPermission() === "default") void requestNotificationPermission()
      }
      window.addEventListener("click", triggerNativePrompt, { once: true })
      window.addEventListener("keydown", triggerNativePrompt, { once: true })
      window.addEventListener("focusin", triggerNativePrompt, { once: true })
      return () => {
        window.removeEventListener("click", triggerNativePrompt)
        window.removeEventListener("keydown", triggerNativePrompt)
        window.removeEventListener("focusin", triggerNativePrompt)
      }
    }
  }, [])

  /* ---------- toast events ---------- */
  useEffect(() => {
    function onToast(e: Event) {
      const detail = (e as CustomEvent<{
        id?: string
        title?: string
        message: string
        variant: ToastVariant
        durationMs?: number
        persistent?: boolean
      }>).detail
      if (!detail?.message) return

      // Deduplicate identical toasts within 2 seconds.
      const dedupKey = `${detail.variant}::${detail.title || ""}::${detail.message}`
      const DEDUP_MS = 2000
      const now = Date.now()
      const lastSeen = dedupRef.current.get(dedupKey)
      if (lastSeen && now - lastSeen < DEDUP_MS) return
      dedupRef.current.set(dedupKey, now)
      for (const [k, ts] of dedupRef.current.entries()) if (now - ts > DEDUP_MS * 3) dedupRef.current.delete(k)

      const variant: ToastVariant = detail.variant || "info"
      const parsed = parseMessage(detail.title, detail.message)
      // Document event notifications (they carry a title + tracking number) stay until dismissed.
      const isDocumentEvent = Boolean(parsed.title && parsed.trackingNo && variant !== "success")
      const durationMs = detail.persistent || (isDocumentEvent && detail.durationMs === undefined)
        ? 0
        : Math.max(1500, detail.durationMs ?? DEFAULT_DURATION[variant])
      const isReturned = variant === "error" && /returned/i.test(`${parsed.title} ${detail.message}`)

      const id = detail.id || uid()
      const next: ToastItem = {
        id,
        title:
          parsed.title ||
          (variant === "success" ? "Success" : variant === "error" ? (isReturned ? "Returned" : "Action required") : variant === "warning" ? "Warning" : "Notification"),
        message: parsed.message,
        trackingNo: parsed.trackingNo,
        details: parsed.details,
        variant,
        isReturned,
        createdAt: now,
        durationMs,
        remainingMs: durationMs,
      }
      setItems((prev) => [next, ...prev.filter((x) => x.id !== id)].slice(0, MAX_ITEMS))
    }

    function onDismiss(e: Event) {
      const id = (e as CustomEvent<{ id?: string }>).detail?.id
      if (id) triggerDismiss(id)
    }

    window.addEventListener(toastApi._eventName, onToast)
    window.addEventListener(toastApi._dismissEventName, onDismiss)
    window.addEventListener(toastApi._clearEventName, clearAll)
    return () => {
      window.removeEventListener(toastApi._eventName, onToast)
      window.removeEventListener(toastApi._dismissEventName, onDismiss)
      window.removeEventListener(toastApi._clearEventName, clearAll)
    }
  }, [])

  if (items.length === 0) return null

  const total = items.length
  const expanded = total > 1 && (pinnedOpen || isHovered)
  const peekCount = Math.min(total - 1, 2)

  const renderCard = (t: ToastItem) => {
    const s = VARIANT_STYLE[t.variant]
    const Icon =
      t.variant === "success" ? CircleCheck : t.variant === "error" ? (t.isReturned ? Undo2 : CircleAlert) : t.variant === "warning" ? TriangleAlert : Bell
    const progress = t.durationMs > 0 ? t.remainingMs / t.durationMs : 0
    return (
      <div
        role={t.variant === "error" ? "alert" : "status"}
        className="relative overflow-hidden rounded-xl border border-border/80 bg-popover shadow-lg"
      >
        <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${s.accent}`} />
        <div className="flex items-start gap-3 py-3 pl-4 pr-2.5">
          <span className={`mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full ${s.iconWrap}`}>
            <Icon className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-semibold text-foreground">{t.title}</span>
              <span className="shrink-0 text-[10px] font-medium text-muted-foreground">{formatRelativeTime(t.createdAt)}</span>
            </div>
            {t.trackingNo ? (
              <span className="mt-1 inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground/90">
                #{t.trackingNo}
              </span>
            ) : null}
            {t.message ? <p className="mt-1 text-[13px] leading-snug text-muted-foreground wrap-break-word">{t.message}</p> : null}
            {t.details.length ? (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {t.details.map((d, i) => (
                  <span key={i} className="inline-flex max-w-full items-center truncate rounded-md border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium text-foreground/80">
                    {d}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              triggerDismiss(t.id)
            }}
            className="-mt-0.5 shrink-0 rounded-md p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            aria-label="Dismiss notification"
            title="Dismiss"
          >
            <X className="size-4" />
          </button>
        </div>
        {t.durationMs > 0 ? (
          <div className="absolute inset-x-0 bottom-0 h-0.5 bg-muted" aria-hidden>
            <div className={`h-full ${s.bar} opacity-60 transition-[width] duration-200 ease-linear`} style={{ width: `${progress * 100}%` }} />
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[9999] flex w-[min(380px,calc(100vw-2rem))] flex-col sm:bottom-6 sm:right-6"
      aria-live="polite"
    >
      <div className="pointer-events-auto w-full" onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)}>
        {/* Header (only when several notifications) */}
        {total > 1 ? (
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPinnedOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/80 bg-popover px-3 text-xs font-medium text-foreground shadow-sm transition hover:bg-muted"
              aria-expanded={expanded}
            >
              <Bell className="size-3.5 text-primary" />
              {total} notifications
              {expanded ? <ChevronDown className="size-3.5 text-muted-foreground" /> : <ChevronUp className="size-3.5 text-muted-foreground" />}
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex h-7 items-center rounded-full border border-border/80 bg-popover px-3 text-xs font-medium text-muted-foreground shadow-sm transition hover:bg-muted hover:text-destructive"
              title="Dismiss all notifications"
            >
              Clear all
            </button>
          </div>
        ) : null}

        {expanded ? (
          /* Expanded: newest at the bottom, scroll if many */
          <div className="flex max-h-[min(70vh,560px)] flex-col-reverse gap-2 overflow-y-auto overscroll-contain pr-0.5">
            {items.map((t) => (
              <div
                key={t.id}
                className="transition-all duration-200 ease-out"
                style={{ transform: t.isDismissing ? "translateX(110%)" : "none", opacity: t.isDismissing ? 0 : 1 }}
              >
                {renderCard(t)}
              </div>
            ))}
          </div>
        ) : (
          /* Collapsed: newest card in front, up to two "peeking" cards behind */
          <div className="relative" style={{ paddingTop: peekCount * 8 }}>
            {items.slice(1, 1 + peekCount).map((t, i) => (
              <div
                key={t.id}
                aria-hidden
                className="absolute inset-x-0 bottom-0 rounded-xl border border-border/80 bg-popover shadow-md transition-all duration-300"
                style={{
                  top: (peekCount - 1 - i) * 8,
                  transform: `scale(${1 - (i + 1) * 0.04})`,
                  transformOrigin: "top center",
                  opacity: 1 - (i + 1) * 0.2,
                  zIndex: 10 - i,
                }}
              />
            ))}
            <div
              className="relative z-20 transition-all duration-200 ease-out"
              style={{ transform: items[0].isDismissing ? "translateX(110%)" : "none", opacity: items[0].isDismissing ? 0 : 1 }}
            >
              {renderCard(items[0])}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
