// Ends the login when the browser (every tab of the system) is closed without
// logging out, so the next visit asks for the username and password again.
//
// The login stays in localStorage (the whole app reads the token from there).
// Every open tab stamps a heartbeat into localStorage every few seconds. When
// the app starts, a recent heartbeat means another tab is open or this tab was
// just reloaded, so the login is kept. If the heartbeat is old, the open tabs
// are asked directly (background tabs can be slow to stamp); if none answers,
// the browser was closed, and the stored login is cleared.

const ALIVE_KEY = "dts:session-alive"
const CHANNEL_NAME = "dts-session"
const BEAT_MS = 5_000
const FRESH_MS = 15_000
const ASK_TABS_MS = 600

const hasChannel = typeof BroadcastChannel !== "undefined"

function hasStoredLogin(): boolean {
  return Boolean(localStorage.getItem("token") || sessionStorage.getItem("token"))
}

export function clearStoredLogin(): void {
  for (const storage of [localStorage, sessionStorage]) {
    storage.removeItem("token")
    storage.removeItem("user")
  }
}

export function markSessionAlive(): void {
  try {
    localStorage.setItem(ALIVE_KEY, String(Date.now()))
  } catch {
    // storage full or blocked: nothing to do
  }
}

function anotherTabIsOpen(): Promise<boolean> {
  if (!hasChannel) return Promise.resolve(false)
  return new Promise((resolve) => {
    const channel = new BroadcastChannel(CHANNEL_NAME)
    const timer = window.setTimeout(() => {
      channel.close()
      resolve(false)
    }, ASK_TABS_MS)
    channel.onmessage = (e) => {
      if (e.data === "pong") {
        window.clearTimeout(timer)
        channel.close()
        resolve(true)
      }
    }
    channel.postMessage("ping")
  })
}

/** Run once before the app renders. Clears the login if the browser had been closed. */
export async function endSessionIfBrowserWasClosed(): Promise<void> {
  try {
    if (!hasStoredLogin()) return
    const last = Number(localStorage.getItem(ALIVE_KEY) || 0)
    if (Date.now() - last < FRESH_MS) return
    if (await anotherTabIsOpen()) return
    clearStoredLogin()
  } catch {
    // never block the app from starting
  }
}

/** Run once after the check: keeps this tab's heartbeat going and answers other tabs. */
export function startSessionHeartbeat(): void {
  markSessionAlive()
  window.setInterval(markSessionAlive, BEAT_MS)
  window.addEventListener("pagehide", markSessionAlive)
  document.addEventListener("visibilitychange", markSessionAlive)

  if (hasChannel) {
    const channel = new BroadcastChannel(CHANNEL_NAME)
    channel.onmessage = (e) => {
      if (e.data === "ping") channel.postMessage("pong")
    }
  }
}
