import { useEffect, useState } from "react"
import AdminDashboardPage from "./admin/pages/AdminDashboardPage"
import LoginPage from "./admin/pages/LoginPage"
import ProcurementDashboardPage from "./procurementusers/pages/ProcurementDashboardPage"
import UserDashboardPage from "./users/pages/UserDashboardPage"
import ToastHost from "./components/ToastHost"
import { useScheduleGuard } from "./hooks/useScheduleGuard"
import PublicTrackingPage from "./pages/PublicTrackingPage"
import { getTrackingNoFromLocation } from "./lib/trackingUrl"
import { toast } from "./lib/toast"
import { SESSION_EXPIRED_MESSAGE } from "./lib/apiErrors"

type User = {
  username: string
  role: string
  token: string
  fullName?: string
  office?: string
}

function App() {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token")
      const rawUser = localStorage.getItem("user") || sessionStorage.getItem("user")
      if (!token || !rawUser) return null

      const parsed = JSON.parse(rawUser) as { username?: string; role?: string; fullName?: string; office?: string } | null
      if (!parsed?.username || !parsed?.role) return null

      return {
        username: parsed.username,
        role: parsed.role,
        token,
        fullName: parsed.fullName,
        office: parsed.office,
      }
    } catch {
      return null
    }
  })

  function onLogout() {
    // Clear stored data
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    sessionStorage.removeItem('token')
    sessionStorage.removeItem('user')
    setUser(null)
  }

  // Auto-logout when outside working hours (does nothing for admins)
  useScheduleGuard(user?.role, onLogout)

  // Auto-logout when any API call answers 401 (login expired, account removed,
  // office hours over), telling the user why on the login page.
  useEffect(() => {
    const onAuthLogout = (e: Event) => {
      const message = (e as CustomEvent<{ message?: string }>).detail?.message || SESSION_EXPIRED_MESSAGE
      onLogout()
      // Shown after the login page (and its toast host) has rendered.
      setTimeout(() => toast.warning(message, { durationMs: 10000 }), 300)
    }
    window.addEventListener('auth:logout', onAuthLogout)
    return () => window.removeEventListener('auth:logout', onAuthLogout)
  }, [onLogout])

  // Logging out in one tab logs out every other open tab of the system too.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if ((e.key === 'token' || e.key === null) && !localStorage.getItem('token')) setUser(null)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Public QR-code tracking page (/track/<trackingNo>) — no login required.
  const publicTrackingNo = getTrackingNoFromLocation()
  if (publicTrackingNo) {
    return <PublicTrackingPage trackingNo={publicTrackingNo} />
  }

  // If user is logged in
  if (user) {
    // Route based on role
    if (user.role === 'superadmin' || user.role === 'admin') {
      return (
        <>
          <ToastHost />
          <AdminDashboardPage onLogout={onLogout} />
        </>
      )
    }
    if (user.role === 'procurement') {
      return (
        <>
          <ToastHost />
          <ProcurementDashboardPage onLogout={onLogout} user={user} />
        </>
      )
    }
    // Regular users (staff, viewer, etc.)
    return (
      <>
        <ToastHost />
        <UserDashboardPage onLogout={onLogout} user={user} />
      </>
    )
  }

  return (
    <>
      <ToastHost />
      <LoginPage
        onLoginSuccess={({ username, role, token, fullName, office }) => {
          const userData = { username, role, token, fullName, office }
          setUser(userData)
        }}
      />
    </>
  )
}

export default App
