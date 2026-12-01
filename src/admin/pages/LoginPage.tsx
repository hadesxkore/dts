import { useMemo, useState } from "react"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { toast } from "../../lib/toast"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
  const [keepMeSignedIn, setKeepMeSignedIn] = useState(true)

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

      // Store in selected storage
      const storage = keepMeSignedIn ? localStorage : sessionStorage
      storage.setItem('token', data.token)
      storage.setItem('user', JSON.stringify(data.user))


      onLoginSuccess({
        username: data.user.username,
        role: data.user.role,
        token: data.token,
        fullName: data.user.fullName,
        office: data.user.office,
      })
      toast.success('Login successful.')
      setPassword('')
    } catch (err) {

      setError('Login failed. Please try again.')
      toast.error('Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(420px,520px)_1fr]">
      {/* Form column */}
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl border bg-card shadow-xs">
            <img src="/images/Bataan.png" alt="Province of Bataan seal" className="size-8 object-contain" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Bataan DTS</div>
            <div className="text-xs text-muted-foreground">Document Tracking System · The Bunker</div>
          </div>
        </div>

        <div className="flex flex-1 items-center">
          <div className="w-full max-w-sm py-12">
            <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Sign in with the account issued by your system administrator.
            </p>

            <form onSubmit={onSubmit} className="mt-8 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-10"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 pr-10"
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

              <div className="flex items-center gap-2">
                <Checkbox
                  id="keep-signed-in"
                  checked={keepMeSignedIn}
                  onCheckedChange={(v) => setKeepMeSignedIn(v === true)}
                />
                <Label htmlFor="keep-signed-in" className="font-normal text-muted-foreground">
                  Keep me signed in on this computer
                </Label>
              </div>

              {error ? (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}

              <Button type="submit" className="h-10 w-full" disabled={!canSubmit || loading}>
                {loading ? <Loader2 className="animate-spin" /> : null}
                {loading ? "Signing in…" : "Sign in"}
              </Button>
            </form>

            <p className="mt-8 text-xs text-muted-foreground">
              Forgot your password or locked out? Contact your system administrator.
            </p>
          </div>
        </div>

        <div className="text-xs text-muted-foreground">
          Provincial Government of Bataan · {new Date().getFullYear()}
        </div>
      </div>

      {/* Photo column */}
      <div className="hidden p-3 lg:block">
        <div className="relative size-full overflow-hidden rounded-2xl">
        <img
          src="/images/background.jpg"
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
        <div className="absolute inset-0 bg-[linear-gradient(to_top,oklch(0.15_0.02_262/0.75),oklch(0.15_0.02_262/0.05)_55%)]" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <div className="max-w-md">
            <div className="text-2xl font-semibold tracking-tight">Bataan Capitol</div>
            <p className="mt-1 text-sm text-white/80">
              Purchase requests, obligation requests and vouchers — tracked from the requesting
              office through to release.
            </p>
          </div>
        </div>
        </div>
      </div>
    </div>
  )
}
