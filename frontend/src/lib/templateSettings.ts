// Which print templates are shown (Settings → Templates, on/off per template).
// A template that is off has its preview button (PR / OBR / PO / DV) hidden on
// every page. Loaded once and shared; the Settings page updates it on save.
import { useEffect, useSyncExternalStore } from "react"
import API_URL from "./api"

export type TemplateType = "PR" | "OBR" | "PO" | "DV"
export type EnabledTemplates = Record<TemplateType, boolean>

const ALL_ON: EnabledTemplates = { PR: true, OBR: true, PO: true, DV: true }
const RELOAD_AFTER_MS = 5 * 60000

let current: EnabledTemplates = ALL_ON
let loadPromise: Promise<void> | null = null
let lastLoadedAt = 0
const listeners = new Set<() => void>()

function getEnabledTemplates(): EnabledTemplates {
  return current
}

export function setEnabledTemplates(next: Partial<EnabledTemplates>): void {
  current = {
    PR: next.PR ?? current.PR,
    OBR: next.OBR ?? current.OBR,
    PO: next.PO ?? current.PO,
    DV: next.DV ?? current.DV,
  }
  listeners.forEach((l) => l())
}

/** Fetch the on/off switches from the server (again). */
export function refreshEnabledTemplates(): Promise<void> {
  loadPromise = (async () => {
    try {
      const res = await fetch(`${API_URL}/settings/templates?_t=${Date.now()}`, { cache: "no-store" })
      const data = res.ok ? await res.json() : null
      lastLoadedAt = Date.now()
      if (data?.enabledTemplates) setEnabledTemplates(data.enabledTemplates)
    } catch {
      // keep what we have (all on until the server answers)
    }
  })()
  return loadPromise
}

function ensureEnabledTemplates(): Promise<void> {
  if (loadPromise && Date.now() - lastLoadedAt < RELOAD_AFTER_MS) return loadPromise
  return refreshEnabledTemplates()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** { PR, OBR, PO, DV }: true = shown. Re-renders when a switch changes. */
export function useEnabledTemplates(): EnabledTemplates {
  useEffect(() => {
    void ensureEnabledTemplates()
  }, [])
  return useSyncExternalStore(subscribe, getEnabledTemplates, getEnabledTemplates)
}
