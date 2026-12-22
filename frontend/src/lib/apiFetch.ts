/**
 * apiFetch
 *
 * A thin wrapper around fetch() that attaches the JWT token from storage.
 * Logging out on an expired login (401) is handled for every request by the
 * fetch guard in ./apiErrors (installApiGuard), so it is not repeated here.
 * A 403 means "not allowed to do this", not "logged out", and keeps the session.
 */

const RAW_API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api'
const API_URL = RAW_API_URL.replace(/\/$/, '').endsWith('/api')
    ? RAW_API_URL.replace(/\/$/, '')
    : `${RAW_API_URL.replace(/\/$/, '')}/api`

export default API_URL

export async function apiFetch(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
    const token = localStorage.getItem('token') || sessionStorage.getItem('token')

    const headers = new Headers(init.headers)
    if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`)
    }

    return fetch(input, { ...init, headers })
}
