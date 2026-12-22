// Keeps the notifications a user received, so they can be read again from the
// bell after the toast is gone. Saved per account in localStorage.
//
// It is also the single place that drops duplicates: a page and its parent can
// each hold a socket, so the same event can arrive twice.

export type NotificationVariant = "info" | "returned" | "warning"

export type AppNotification = {
  id: string
  title: string
  message: string
  trackingNo?: string
  documentId?: string
  variant: NotificationVariant
  createdAt: number
  read: boolean
}

const MAX_ITEMS = 50
const DUPLICATE_WINDOW_MS = 5000
const STORAGE_PREFIX = "dts:notifications:"

type Listener = () => void
const listeners = new Set<Listener>()
const recent = new Map<string, number>()

let cachedKey: string | null = null
let cachedItems: AppNotification[] = []

function accountKey(): string {
  try {
    const raw = localStorage.getItem("user")
    if (!raw) return ""
    const u = JSON.parse(raw) as Record<string, unknown>
    return String(u.id || u._id || u.username || "")
  } catch {
    return ""
  }
}

function load(): AppNotification[] {
  const key = accountKey()
  if (key === cachedKey) return cachedItems
  cachedKey = key
  cachedItems = []
  if (!key) return cachedItems
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_PREFIX + key) || "[]")
    if (Array.isArray(parsed)) cachedItems = parsed.filter((n) => n && typeof n.id === "string").slice(0, MAX_ITEMS)
  } catch {
    cachedItems = []
  }
  return cachedItems
}

function save(items: AppNotification[]) {
  cachedItems = items
  const key = cachedKey
  if (key) {
    try {
      localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(items))
    } catch {
      // Storage full or blocked: the list still works for this visit.
    }
  }
  listeners.forEach((l) => l())
}

/** True when the same notification was already taken in the last few seconds. */
export function isDuplicateNotification(key: string, windowMs = DUPLICATE_WINDOW_MS): boolean {
  const now = Date.now()
  const last = recent.get(key)
  if (last !== undefined && now - last < windowMs) return true
  recent.set(key, now)
  if (recent.size > 200) {
    for (const [k, t] of recent) if (now - t > 60000) recent.delete(k)
  }
  return false
}

/**
 * Records a notification. Returns false when it is a duplicate, so the caller
 * can skip the toast and desktop popup as well.
 */
export function addNotification(input: {
  title: string
  message: string
  trackingNo?: string
  documentId?: string
  variant?: NotificationVariant
}): boolean {
  const dedupeKey = `${input.title}::${input.message}::${input.trackingNo || input.documentId || ""}`
  if (isDuplicateNotification(dedupeKey)) return false
  const item: AppNotification = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    title: input.title,
    message: input.message,
    trackingNo: input.trackingNo,
    documentId: input.documentId,
    variant: input.variant ?? "info",
    createdAt: Date.now(),
    read: false,
  }
  save([item, ...load()].slice(0, MAX_ITEMS))
  return true
}

export function getNotifications(): AppNotification[] {
  return load()
}

export function subscribeNotifications(listener: Listener): () => void {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    // Another tab added or read one, or a different account logged in.
    if (e.key === null || e.key === "user" || (e.key && e.key.startsWith(STORAGE_PREFIX))) {
      cachedKey = null
      listener()
    }
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

export function markNotificationRead(id: string) {
  const items = load()
  if (!items.some((n) => n.id === id && !n.read)) return
  save(items.map((n) => (n.id === id ? { ...n, read: true } : n)))
}

export function markAllNotificationsRead() {
  const items = load()
  if (!items.some((n) => !n.read)) return
  save(items.map((n) => (n.read ? n : { ...n, read: true })))
}

export function clearNotifications() {
  save([])
}
