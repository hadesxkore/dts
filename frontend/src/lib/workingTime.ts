// Working-time clock for Turn-Around Time (TAT) and office deadlines.
//
// A task's allowed duration only counts time inside the official working hours
// set in Settings → Default Schedule, and skips the holidays / special hours set
// in Settings → Special Dates. "1 day" means one working day (the average length
// of the enabled weekdays), so a document received Friday afternoon with a
// 1-day limit is due Monday afternoon, not Saturday.
//
// All times are Philippine time (Asia/Manila, UTC+8, no daylight saving).
// Mirrors backend/utils/workingTime.js: keep the two in step.
import { useEffect, useSyncExternalStore } from "react"

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

export type WeekdayKey = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday"
export type DaySchedule = { enabled: boolean; from: string; to: string }
export type WorkSchedule = Record<WeekdayKey, DaySchedule>
export type SpecialDate = {
  id?: string
  date: string // "YYYY-MM-DD" (a recurrent date matches on its MM-DD only)
  from: string | null
  to: string | null
  description?: string
  section: "recurrent" | "non-recurrent"
}
export type WorkSettings = { schedule: WorkSchedule; specialDates: SpecialDate[] }

const MANILA_OFFSET_MS = 8 * 3600000
const DAY_MS = 24 * 3600000
const FALLBACK_WORKDAY_MS = 8 * 3600000
const MAX_DAYS = 3660 // never walk more than ~10 years

const WEEKDAY_BY_INDEX: WeekdayKey[] = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]

export const DEFAULT_WORK_SCHEDULE: WorkSchedule = {
  monday: { enabled: true, from: "08:00", to: "17:00" },
  tuesday: { enabled: true, from: "08:00", to: "17:00" },
  wednesday: { enabled: true, from: "08:00", to: "17:00" },
  thursday: { enabled: true, from: "08:00", to: "17:00" },
  friday: { enabled: true, from: "08:00", to: "17:00" },
  saturday: { enabled: false, from: "", to: "" },
  sunday: { enabled: false, from: "", to: "" },
}

/** "HH:MM" (24h) or "h:mm AM/PM" → minutes after midnight, or null. */
export function timeToMinutes(raw: string | null | undefined): number | null {
  const str = String(raw ?? "").trim().toUpperCase()
  if (!str) return null
  const m = str.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/)
  if (!m) return null
  let hours = parseInt(m[1], 10)
  const minutes = m[2] ? parseInt(m[2], 10) : 0
  if (m[3] === "PM" && hours < 12) hours += 12
  if (m[3] === "AM" && hours === 12) hours = 0
  if (hours > 24 || minutes > 59) return null
  return hours * 60 + minutes
}

function windowMinutes(from: string | null | undefined, to: string | null | undefined): [number, number] | null {
  const a = timeToMinutes(from)
  const b = timeToMinutes(to)
  if (a === null || b === null || b <= a) return null
  return [a, b]
}

/** Working window of one Manila calendar day (given as the UTC ms of its midnight), in minutes. */
function dayWindow(dayStartUtc: number, settings: WorkSettings): [number, number] | null {
  const d = new Date(dayStartUtc + MANILA_OFFSET_MS)
  const yyyy = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0")
  const dd = String(d.getUTCDate()).padStart(2, "0")
  const full = `${yyyy}-${mm}-${dd}`
  const mmdd = `${mm}-${dd}`

  const special = settings.specialDates.find((sd) => {
    const date = String(sd?.date || "")
    if (sd?.section === "non-recurrent") return date === full
    return (date.length === 10 ? date.slice(5) : date) === mmdd
  })
  if (special) return windowMinutes(special.from, special.to) // no hours = holiday

  const day = settings.schedule[WEEKDAY_BY_INDEX[d.getUTCDay()]]
  if (!day?.enabled) return null
  return windowMinutes(day.from, day.to)
}

/**
 * Working milliseconds between two instants. Stops counting once the total
 * reaches `cap`, which keeps "is it past the limit?" checks cheap.
 */
export function workingMsBetween(startMs: number, endMs: number, settings: WorkSettings = getWorkSettings(), cap = Infinity): number {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0
  let dayStart = Math.floor((startMs + MANILA_OFFSET_MS) / DAY_MS) * DAY_MS - MANILA_OFFSET_MS
  let total = 0
  for (let i = 0; dayStart < endMs && i < MAX_DAYS; i++, dayStart += DAY_MS) {
    const w = dayWindow(dayStart, settings)
    if (w) {
      const from = Math.max(dayStart + w[0] * 60000, startMs)
      const to = Math.min(dayStart + w[1] * 60000, endMs)
      if (to > from) total += to - from
      if (total >= cap) return total
    }
  }
  return total
}

/** Length of one working day: the average of the enabled weekdays (8 hours if none). */
export function workdayMs(settings: WorkSettings = getWorkSettings()): number {
  const lengths = Object.values(settings.schedule)
    .filter((d) => d?.enabled)
    .map((d) => windowMinutes(d.from, d.to))
    .filter((w): w is [number, number] => w !== null)
    .map(([a, b]) => (b - a) * 60000)
  if (lengths.length === 0) return FALLBACK_WORKDAY_MS
  return lengths.reduce((s, x) => s + x, 0) / lengths.length
}

/** A task duration such as "2 days" or "4 hours", as working milliseconds (0 if unreadable). */
export function durationToWorkingMs(durationStr: string, settings: WorkSettings = getWorkSettings()): number {
  const s = String(durationStr || "").toLowerCase().trim()
  const match = s.match(/^(\d+(?:\.\d+)?)\s*(day|days|hour|hours|hr|hrs|min|mins|minute|minutes|sec|secs|second|seconds)$/)
  if (!match) return 0
  const value = parseFloat(match[1])
  const unit = match[2]
  if (unit.startsWith("day")) return value * workdayMs(settings)
  if (unit.startsWith("hour") || unit === "hr" || unit === "hrs") return value * 3600000
  if (unit.startsWith("min")) return value * 60000
  if (unit.startsWith("sec")) return value * 1000
  return 0
}

/** True when the working time from start to end is longer than the allowed working time. */
export function exceedsWorkingLimit(startMs: number, endMs: number, limitWorkingMs: number, settings: WorkSettings = getWorkSettings()): boolean {
  if (!(limitWorkingMs > 0)) return false
  return workingMsBetween(startMs, endMs, settings, limitWorkingMs + 1) > limitWorkingMs
}

// ── Shared settings store (loaded once, refreshed after Settings saves) ─────

let current: WorkSettings = { schedule: DEFAULT_WORK_SCHEDULE, specialDates: [] }
let loadPromise: Promise<void> | null = null
let lastLoadedAt = 0
const RELOAD_AFTER_MS = 5 * 60000
const listeners = new Set<() => void>()

export function getWorkSettings(): WorkSettings {
  return current
}

export function setWorkSettings(next: Partial<WorkSettings>): void {
  current = {
    schedule: next.schedule ? { ...DEFAULT_WORK_SCHEDULE, ...next.schedule } : current.schedule,
    specialDates: Array.isArray(next.specialDates) ? next.specialDates : current.specialDates,
  }
  listeners.forEach((l) => l())
}

/** Fetch the schedule and special dates from the server (again). */
export function refreshWorkSettings(): Promise<void> {
  loadPromise = (async () => {
    try {
      const t = Date.now()
      const [schedRes, specialRes] = await Promise.all([
        fetch(`${API_URL}/settings/schedule?_t=${t}`, { cache: "no-store" }),
        fetch(`${API_URL}/settings/special-dates?_t=${t}`, { cache: "no-store" }),
      ])
      const schedData = schedRes.ok ? await schedRes.json() : null
      const specialData = specialRes.ok ? await specialRes.json() : null
      lastLoadedAt = Date.now()
      setWorkSettings({
        schedule: schedData?.defaultSchedule ?? undefined,
        specialDates: Array.isArray(specialData?.specialDates) ? specialData.specialDates : undefined,
      })
    } catch {
      // keep what we have: the default schedule until the server answers
    }
  })()
  return loadPromise
}

/** Load the settings unless they were loaded recently. */
export function ensureWorkSettings(): Promise<void> {
  if (loadPromise && Date.now() - lastLoadedAt < RELOAD_AFTER_MS) return loadPromise
  return refreshWorkSettings()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Re-renders the component when the schedule or special dates change. */
export function useWorkSettings(): WorkSettings {
  useEffect(() => {
    void ensureWorkSettings()
  }, [])
  return useSyncExternalStore(subscribe, getWorkSettings, getWorkSettings)
}
