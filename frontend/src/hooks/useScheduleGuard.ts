/**
 * useScheduleGuard
 *
 * Logs an end user / procurement user out when office hours end
 * (Settings → Default Schedule / Special Dates), e.g. exactly at 6:00 PM.
 *
 * The server decides (GET /api/auth/office-hours, server clock in Philippine
 * time), so a wrong PC clock cannot keep anyone signed in. On each check it
 * returns how long until closing time and a timer fires right then; a check
 * every 30 seconds (and whenever the tab becomes visible again, e.g. after the
 * computer wakes from sleep) catches anything else. The server also refuses
 * every request from these accounts outside office hours.
 *
 * Admins (admin / superadmin) are never logged out by this.
 */
import { useEffect, useRef } from 'react'
import { toast } from '../lib/toast'
import API_URL from '../lib/api'

type OfficeHoursStatus = { exempt: boolean; allowed: boolean; msUntilEnd: number | null; message: string }

async function fetchStatus(): Promise<{ status: OfficeHoursStatus | null; message: string; ended: boolean }> {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token')
  if (!token) return { status: null, message: '', ended: false }
  try {
    const res = await fetch(`${API_URL}/auth/office-hours?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    })
    const data = await res.json().catch(() => null)
    // The server refuses requests outside office hours with this code.
    if (res.status === 401 && data?.code === 'OUTSIDE_OFFICE_HOURS') {
      return { status: null, message: String(data.message || ''), ended: true }
    }
    if (!res.ok || !data) return { status: null, message: '', ended: false }
    return { status: data as OfficeHoursStatus, message: String(data.message || ''), ended: !data.allowed }
  } catch {
    // Network error: try again on the next check.
    return { status: null, message: '', ended: false }
  }
}

export function useScheduleGuard(role: string | undefined, onLogout: () => void) {
  const onLogoutRef = useRef(onLogout)
  useEffect(() => {
    onLogoutRef.current = onLogout
  }, [onLogout])

  useEffect(() => {
    const normalizedRole = String(role || '').trim().toLowerCase()
    // Admins and Superadmins are never limited by office hours
    if (!normalizedRole || normalizedRole === 'admin' || normalizedRole === 'superadmin') return

    let cancelled = false
    let closingTimer: ReturnType<typeof setTimeout> | null = null

    function forceLogout(message: string) {
      if (cancelled) return
      cancelled = true
      toast.error(message || 'Office hours are over. You have been logged out.')
      onLogoutRef.current()
    }

    async function check() {
      if (cancelled) return
      const { status, message, ended } = await fetchStatus()
      if (cancelled) return
      if (ended) return forceLogout(message)
      if (!status || status.exempt) return

      if (closingTimer) clearTimeout(closingTimer)
      closingTimer = null
      if (status.msUntilEnd !== null && status.msUntilEnd >= 0) {
        // Ask the server again right after closing time; it returns the reason.
        closingTimer = setTimeout(check, status.msUntilEnd + 1000)
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }

    check()
    const interval = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
      if (closingTimer) clearTimeout(closingTimer)
    }
  }, [role])
}
