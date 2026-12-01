/**
 * Public URL that a scanned QR code opens to show a document's history.
 *
 * Set VITE_PUBLIC_APP_URL (e.g. https://dts.bataan.gov.ph) so QR codes printed
 * from any machine, including localhost during development, point to the live
 * site. Falls back to the current origin.
 */
export function buildTrackingUrl(trackingNo: string): string {
  const base = String(import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin).replace(/\/+$/, "")
  return `${base}/track/${encodeURIComponent(String(trackingNo || "").trim())}`
}

/** Returns the tracking number when the current page is /track/<trackingNo>, otherwise null. */
export function getTrackingNoFromLocation(): string | null {
  const m = window.location.pathname.match(/^\/track\/([^/]+)\/?$/)
  if (!m) return null
  try {
    return decodeURIComponent(m[1]).trim() || null
  } catch {
    return null
  }
}
