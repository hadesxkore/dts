/**
 * Clear error messages and automatic logout for every API call.
 *
 * - friendlyError(): turns raw server text ('{"message":"..."}'), browser network
 *   errors ("Failed to fetch") and terse server phrases into a sentence a user can act on.
 * - readApiError(res): reads a failed response and returns that sentence.
 * - installApiGuard(): wraps window.fetch once, at startup, so that
 *     • a 401 from the API (login expired, account removed, office hours over)
 *       logs the user out with the reason, from any page, and
 *     • a request that cannot reach the server fails with a clear message
 *       instead of "Failed to fetch".
 */
import API_URL from "./api"

export const NETWORK_ERROR_MESSAGE =
  "Cannot reach the server. Check your internet connection and try again."
export const SESSION_EXPIRED_MESSAGE =
  "Your login has expired. Please log in again."

const STATUS_MESSAGES: Record<number, string> = {
  400: "Some of the information is not valid. Please check the form and try again.",
  401: SESSION_EXPIRED_MESSAGE,
  403: "You don't have permission to do this. Ask your admin if you think this is wrong.",
  404: "This record could not be found. It may have been deleted. Refresh the page and try again.",
  409: "This record was changed by someone else. Refresh the page and try again.",
  413: "The data you sent is too large.",
  429: "Too many attempts. Please wait a few minutes and try again.",
  500: "Something went wrong on the server. Please try again. If it keeps happening, contact the admin.",
  502: "The server is starting up or unavailable. Please wait a minute and try again.",
  503: "The server is starting up or unavailable. Please wait a minute and try again.",
  504: "The server took too long to respond. Please try again.",
}

/** Pulls `message` out of a JSON error body; returns other text unchanged. */
function extractMessage(raw: string): string {
  const text = String(raw || "").trim()
  if (!text) return ""
  if (text.startsWith("{")) {
    try {
      const data = JSON.parse(text) as { message?: unknown; error?: unknown }
      const m = data?.message ?? data?.error
      return typeof m === "string" ? m.trim() : ""
    } catch {
      return text
    }
  }
  // An HTML or SVG page (proxy error page, wrong address) is never a useful message.
  if (text.startsWith("<")) return ""
  return text
}

/** Rewrites terse server phrases into plain sentences. */
function rephrase(message: string): string {
  const m = message.trim()
  const privilege = m.match(/^Forbidden: Missing privilege '([^']+)'/i)
  if (privilege) {
    return `You don't have permission to do this. Your office needs the "${privilege[1]}" privilege. Ask your admin if you think this is wrong.`
  }
  if (/^Forbidden: insufficient permissions/i.test(m)) return STATUS_MESSAGES[403]
  // Keep the explanation after "Forbidden:", it already says what is not allowed.
  if (/^Forbidden:\s*/i.test(m)) return m.replace(/^Forbidden:\s*/i, "")
  if (/^(Server error|Internal Server Error)$/i.test(m)) return STATUS_MESSAGES[500]
  if (/^(Failed to fetch|NetworkError.*|Load failed|Network request failed)$/i.test(m)) return NETWORK_ERROR_MESSAGE
  if (/^Unexpected token .* is not valid JSON/i.test(m) || /JSON\.parse/i.test(m)) {
    return "The server sent an unexpected response. Please try again. If it keeps happening, contact the admin."
  }
  return m
}

/** A clear, user-facing message for any error value or raw server text. */
export function friendlyError(err: unknown, fallback = "Something went wrong. Please try again.", status?: number): string {
  let raw = ""
  if (err instanceof Error) raw = err.message
  else if (typeof err === "string") raw = err
  else if (err && typeof err === "object" && "message" in err) raw = String((err as { message: unknown }).message ?? "")

  const message = rephrase(extractMessage(raw))
  if (message) return message
  if (status && STATUS_MESSAGES[status]) return STATUS_MESSAGES[status]
  return fallback
}

/** Reads a failed response and returns a clear message for it. Never throws. */
export async function readApiError(res: Response, fallback?: string): Promise<string> {
  let body = ""
  try {
    body = await res.text()
  } catch {
    body = ""
  }
  return friendlyError(body, fallback || STATUS_MESSAGES[res.status] || "Something went wrong. Please try again.", res.status)
}

function isApiRequest(url: string): boolean {
  try {
    const target = new URL(url, window.location.href)
    const api = new URL(API_URL, window.location.href)
    return target.origin === api.origin && target.pathname.startsWith(api.pathname)
  } catch {
    return false
  }
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.href
  return input.url
}

let installed = false
let lastLogoutAt = 0

/** Call once at startup, before the app renders. */
export function installApiGuard() {
  if (installed || typeof window === "undefined") return
  installed = true
  const nativeFetch = window.fetch.bind(window)

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = requestUrl(input)
    const api = isApiRequest(url)

    let response: Response
    try {
      response = await nativeFetch(input, init)
    } catch (err) {
      // Requests the caller cancelled on purpose are passed through untouched.
      if (err instanceof DOMException && err.name === "AbortError") throw err
      if (api) throw new Error(NETWORK_ERROR_MESSAGE)
      throw err
    }

    // A wrong login on the login page is a normal 401, not an expired session.
    const isLoginCall = /\/auth\/login(\?|$)/.test(url)
    const hasSession = Boolean(localStorage.getItem("token") || sessionStorage.getItem("token"))

    if (api && response.status === 401 && !isLoginCall && hasSession) {
      let message = SESSION_EXPIRED_MESSAGE
      try {
        const data = await response.clone().json()
        if (data && typeof data.message === "string" && data.message.trim()) message = data.message.trim()
      } catch {
        /* keep the default message */
      }
      const now = Date.now()
      if (now - lastLogoutAt > 3000) {
        lastLogoutAt = now
        window.dispatchEvent(new CustomEvent("auth:logout", { detail: { message } }))
      }
    }

    return response
  }
}
