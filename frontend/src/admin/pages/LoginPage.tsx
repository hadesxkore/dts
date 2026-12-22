import { useMemo, useState } from "react"
import { Eye, EyeOff, Loader2, Lock, User } from "lucide-react"
import { toast } from "../../lib/toast"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { markSessionAlive } from "../../lib/sessionGuard"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type LoginPageProps = {
  onLoginSuccess: (params: { username: string; role: string; token: string; fullName?: string; office?: string }) => void
}

const RAW_API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
const API_URL = RAW_API_URL.replace(/\/$/, "").endsWith("/api")
  ? RAW_API_URL.replace(/\/$/, "")
  : `${RAW_API_URL.replace(/\/$/, "")}/api`

export default function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = useMemo(() => {
    return username.trim().length > 0 && password.length > 0
  }, [username, password])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    
    const loginEndpoint = `${API_URL}/auth/login`

    try {
      const response = await fetch(loginEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: username.trim(),
          password: password,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        setError(data.message || 'Login failed.')
        toast.error(data.message || 'Login failed.')
        return
      }

      // The whole app reads the login from localStorage. It still ends when the
      // browser is closed without logging out (see lib/sessionGuard.ts).
      localStorage.setItem('token', data.token)
      localStorage.setItem('user', JSON.stringify(data.user))
      markSessionAlive()

      onLoginSuccess({
        username: data.user.username,
        role: data.user.role,
        token: data.token,
        fullName: data.user.fullName,
        office: data.user.office,
      })
      toast.success('Login successful.')
      setPassword('')
    } catch {

      setError('Login failed. Please try again.')
      toast.error('Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-[oklch(0.2_0.03_262)]">
      {/* Background: the Capitol photo, darkened so the card stands out */}
      <img
        src="/images/background.jpg"
        alt=""
        className="absolute inset-0 -z-20 size-full scale-105 object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,oklch(0.18_0.03_262/0.55),oklch(0.14_0.03_262/0.85)_75%)] backdrop-blur-[2px]" />

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-[400px] rounded-2xl border border-white/10 bg-card/95 p-7 shadow-2xl shadow-black/40 backdrop-blur sm:p-9">
          <div className="flex flex-col items-center text-center">
            <img
              src="/images/Bataan.png"
              alt="Province of Bataan seal"
              className="size-20 object-contain drop-shadow-[0_2px_6px_rgb(0_0_0/0.18)]"
            />
            <h1 className="mt-4 text-2xl font-semibold tracking-tight">Bataan DTS</h1>
            <p className="mt-1 text-sm text-muted-foreground">Document Tracking System</p>
          </div>

          <form onSubmit={onSubmit} className="mt-7 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="username"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  placeholder="Enter your username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-11 pl-9"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <Button type="submit" className="mt-2 h-11 w-full text-sm font-semibold" disabled={!canSubmit || loading}>
              {loading ? <Loader2 className="animate-spin" /> : null}
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            Forgot your password or locked out? Contact your system administrator.
          </p>
        </div>
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-white/70">
        Provincial Government of Bataan · {new Date().getFullYear()}
      </footer>
    </div>
  )
}
