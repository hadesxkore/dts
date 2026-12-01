import {
  BarChart3,
  ClipboardCheck,
  Clock3,
  FileText,
  FileStack,
  FolderSearch,
  Inbox,
  Loader,
  Clock4,
  LayoutDashboard,
  Settings,
} from "lucide-react"
import { useEffect, useMemo, useState, useCallback } from "react"
import { useDocumentSocket } from "../../hooks/useSocket"
import ApprovalsPage from "../../admin/pages/ApprovalsPage"
import ReceivedTransferPage from "./ReceivedTransferPage"
import ProcurementReviewPage from "./ProcurementReviewPage"
import ProcurementRecentlyTransferred from "./ProcurementRecentlyTransferred"
import OfficeReportsPage from "../../components/reports/OfficeReportsPage"
import UserProfile from "../../users/pages/UserProfile"
import UserDocuments from "../../users/pages/UserDocuments"
import AllDocumentsPage from "../../admin/pages/AllDocumentsPage"
import API_URL from "../../lib/api"
import { AppShell, type NavSection } from "@/components/layout/AppShell"
import { PageHeader } from "@/components/layout/PageHeader"
import { StatCard } from "@/components/layout/StatCard"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

type DashboardStats = {
  pending: number
  ongoing: number
  exceeded: number
}

function normalizeOfficeKey(officeRaw: string) {
  const s = String(officeRaw || '').trim().toLowerCase()
  if (!s) return ''
  if (s === 'gso' || s.includes('general services') || s.includes('gso')) return 'gso'
  if (s === 'bac' || s.includes('bids') || s.includes('awards') || s.includes('bac')) return 'bac'
  if (s === 'budget' || s.includes('budget')) return 'budget'
  if (s === 'pto' || s.includes('treasurer') || s.includes('pto')) return 'pto'
  if (s === 'pgo' || s.includes('governor') || s.includes('pgo')) return 'pgo'
  if (s.includes('accounting')) return 'accounting'
  if (s.includes('admin')) return 'admin'
  if (s.includes('end user')) return 'end user'
  return s
}

function officeMatches(aRaw: string, bRaw: string) {
  const a = normalizeOfficeKey(aRaw)
  const b = normalizeOfficeKey(bRaw)
  if (!a || !b) return false
  return a === b || a.includes(b) || b.includes(a)
}

function getLastTransferTimeToOffice(rawLogs: any[], officeLower: string) {
  const officeNeedle = normalizeOfficeKey(officeLower)
  if (!officeNeedle) return null
  const prefix = 'transferred to'

  for (let i = rawLogs.length - 1; i >= 0; i -= 1) {
    const labelLower = String(rawLogs[i]?.label || '').trim().toLowerCase()
    let destOffice = ''

    if (labelLower.startsWith(prefix)) {
      const afterPrefix = labelLower.slice(prefix.length).trim()
      if (!afterPrefix) continue
      const officeMatch = afterPrefix.match(/^([^(:]+)/)
      destOffice = String(officeMatch ? officeMatch[1] : afterPrefix).trim()
    } else {
      // Legacy: "Approved: Transferred to OFFICE (...)"
      const legacyMatch = labelLower.match(/approved[:\s]+transferred\s+to\s+([^(:]+)/i)
      if (legacyMatch) destOffice = normalizeOfficeKey(String(legacyMatch[1]).trim()) || ''
    }

    if (!destOffice) continue
    if (!officeMatches(destOffice, officeNeedle)) continue

    const ts = new Date(String(rawLogs[i]?.createdAt || '')).getTime()
    return Number.isFinite(ts) ? ts : null
  }

  return null
}

function getLastTransferIndexToOffice(rawLogs: any[], officeLower: string) {
  const officeNeedle = normalizeOfficeKey(officeLower)
  if (!officeNeedle) return null
  const prefix = 'transferred to'

  for (let i = rawLogs.length - 1; i >= 0; i -= 1) {
    const labelLower = String(rawLogs[i]?.label || '').trim().toLowerCase()
    let destOffice = ''

    if (labelLower.startsWith(prefix)) {
      const afterPrefix = labelLower.slice(prefix.length).trim()
      if (!afterPrefix) continue
      const officeMatch = afterPrefix.match(/^([^(:]+)/)
      destOffice = String(officeMatch ? officeMatch[1] : afterPrefix).trim()
    } else {
      // Legacy: "Approved: Transferred to OFFICE (...)"
      const legacyMatch = labelLower.match(/approved[:\s]+transferred\s+to\s+([^(:]+)/i)
      if (legacyMatch) destOffice = normalizeOfficeKey(String(legacyMatch[1]).trim()) || ''
    }

    if (!destOffice) continue
    if (!officeMatches(destOffice, officeNeedle)) continue

    return i
  }

  return null
}


function getLastTransferredOffice(rawLogs: any[]) {
  const logs = Array.isArray(rawLogs) ? rawLogs : []
  const prefix = 'transferred to'
  for (let i = logs.length - 1; i >= 0; i -= 1) {
    const labelLower = String(logs[i]?.label || '').trim().toLowerCase()
    // Primary match: starts with "transferred to"
    if (labelLower.startsWith(prefix)) {
      const afterPrefix = labelLower.slice(prefix.length).trim()
      if (!afterPrefix) continue
      const officeMatch = afterPrefix.match(/^([^(:]+)/)
      const destOffice = String(officeMatch ? officeMatch[1] : afterPrefix).trim()
      if (destOffice) return normalizeOfficeKey(destOffice)
    }
    // Legacy back-compat: "Approved: Transferred to OFFICE (...)" format
    const legacyMatch = labelLower.match(/approved[:\s]+transferred\s+to\s+([^(:]+)/i)
    if (legacyMatch) {
      const destOffice = String(legacyMatch[1]).trim()
      if (destOffice) return normalizeOfficeKey(destOffice)
    }
  }
  return null
}


function hasReceivedForOffice(
  doc: { logs?: Array<{ label?: string; byOffice?: string; createdAt?: string }> } | null | undefined,
  officeLower: string
) {
  const currentOffice = normalizeOfficeKey(officeLower)
  if (!currentOffice) return false
  const rawLogs = Array.isArray(doc?.logs) ? (doc?.logs as any[]) : []

  // Find the last transfer to THIS office.
  // We use BOTH timestamp and index-based ordering.
  // - Timestamp is best when present
  // - Index fallback prevents false positives when createdAt is missing/invalid
  const lastTransferTs = getLastTransferTimeToOffice(rawLogs, currentOffice)
  const lastTransferIdx = getLastTransferIndexToOffice(rawLogs, currentOffice)

  // If there is no transfer-to-this-office log, don't count as received for stats.
  // This prevents old "Received" logs from making a doc look Ongoing in an office
  // that it wasn't transferred to.
  if (lastTransferTs == null && lastTransferIdx == null) return false

  return rawLogs.some((l, idx) => {
    const label = String(l?.label || '').trim().toLowerCase()
    const byOffice = String(l?.byOffice || '').trim()
    if (!label.startsWith('received')) return false

    // Check byOffice field (primary) or fall back to checking the label text
    const byOfficeNorm = normalizeOfficeKey(byOffice)
    const officeMatch = byOfficeNorm
      ? officeMatches(byOfficeNorm, currentOffice)
      : label.includes(currentOffice.toLowerCase())
    if (!officeMatch) return false

    // Only count if the Received log came AFTER the transfer to this office.
    // Prefer timestamp comparison when both timestamps are valid; otherwise
    // fall back to array order using the last transfer index.
    const receivedTs = new Date(String(l?.createdAt || '')).getTime()
    if (Number.isFinite(receivedTs) && typeof lastTransferTs === 'number' && Number.isFinite(lastTransferTs)) {
      return receivedTs >= lastTransferTs
    }

    if (typeof lastTransferIdx === 'number') {
      return idx >= lastTransferIdx
    }

    return false
  })
}

function hasReceivedForOfficeLogs(
  rawLogs: Array<{ label?: string; byOffice?: string; createdAt?: string }> | null | undefined,
  officeLower: string
) {
  return hasReceivedForOffice({ logs: rawLogs || [] }, officeLower)
}

function hasApprovalLogByOffice(
  doc: { logs?: Array<{ label?: string; byOffice?: string }> } | null | undefined,
  officeLowerRaw: string
) {
  const officeLower = String(officeLowerRaw || '').trim().toLowerCase()
  if (!officeLower) return false
  const rawLogs = Array.isArray(doc?.logs) ? (doc?.logs as any[]) : []

  for (let i = rawLogs.length - 1; i >= 0; i -= 1) {
    const l = rawLogs[i]
    if (!l) continue
    const labelLower = String(l?.label || '').trim().toLowerCase()

    // If we hit a "transferred to [this office]" OR a "remarks:" from end-user,
    // before seeing any approval log, it means the document is back in our queue!
    if (labelLower.startsWith('remarks:') || labelLower.startsWith('remarks ')) {
      return false
    }

    const byOfficeLower = String(l?.byOffice || '').trim().toLowerCase()
    const isApprovalLabel = labelLower.includes('approved') || labelLower.includes('returned')
    if (!isApprovalLabel) continue

    if (byOfficeLower) {
      if (byOfficeLower === officeLower || byOfficeLower.includes(officeLower) || officeLower.includes(byOfficeLower)) {
        return true
      }
    } else {
      if (labelLower.startsWith(`${officeLower}:`)) return true
      const startsWithOffice = labelLower.startsWith(`${officeLower} `)
      if (startsWithOffice) return true
    }
  }

  return false
}

function hasTransferredToOffice(doc: { logs?: Array<{ label?: string }> } | null | undefined, officeLower: string) {
  const currentOffice = normalizeOfficeKey(officeLower)
  if (!currentOffice) return false
  const rawLogs = Array.isArray(doc?.logs) ? (doc?.logs as any[]) : []
  const lastDest = getLastTransferredOffice(rawLogs)
  if (!lastDest) return false
  return officeMatches(lastDest, currentOffice)
}

function hasTransferredToOfficeLogs(
  rawLogs: Array<{ label?: string }> | null | undefined,
  officeLower: string
) {
  return hasTransferredToOffice({ logs: rawLogs || [] }, officeLower)
}

function ProcurementMyDashboard({ officeLabel, reviewCount: reviewBadge }: { officeLabel: string; reviewCount?: number }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stats, setStats] = useState<DashboardStats>({ pending: 0, ongoing: 0, exceeded: 0 })

  const officeLower = String(officeLabel || "").toLowerCase()
  const isGso = officeLower.includes("gso") || officeLower.includes("general services") || officeLower.includes("pgso")
  const isBac = officeLower.includes("bac") || officeLower.includes("bids") || officeLower.includes("awards")
  const isBudget = officeLower.includes("budget")
  const isPto = officeLower.includes("pto") || officeLower.includes("treasurer")

  const loadStats = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      if (!String(officeLabel || "").trim()) {
        setStats({ pending: 0, ongoing: 0, exceeded: 0 })
        return
      }

      const token = localStorage.getItem("token")

      // Fetch offices for task durations
      const offRes = await fetch(`${API_URL}/offices`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const transferTasksByOffice: Record<string, any[]> = {}
      if (offRes.ok) {
        const offData = await offRes.json()
        const list = Array.isArray(offData?.offices) ? offData.offices : []
        list.forEach((o: any) => {
          const name = String(o?.name || '').toUpperCase()
          transferTasksByOffice[name] = Array.isArray(o?.tasks) ? o.tasks : []
        })
      }

      const response = await fetch(`${API_URL}/documents`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) throw new Error("Failed to fetch documents")

      const data = (await response.json()) as {
        documents: Array<{
          status?: string
          logs?: Array<{ label?: string; byOffice?: string; createdAt?: string }>
          subDocuments?: Array<{
            status?: string
            logs?: Array<{ label?: string; byOffice?: string; createdAt?: string }>
            trackingNo?: string
          }>
        }>
      }
      const docs = Array.isArray(data.documents) ? data.documents : []

      const isTerminalStatus = (statusRaw: string) => {
        const statusLower = String(statusRaw || "").toLowerCase()
        return (
          statusLower === "completed" ||
          statusLower === "returned" ||
          statusLower === "discontinued" ||
          statusLower === "cancelled" ||
          statusLower === "canceled"
        )
      }

      const isInOfficeScope = (statusRaw: string) => {
        const s = String(statusRaw || "").toLowerCase()
        if (isBudget) return s === "in-budget"
        if (isPto) return s === "in-pto"
        if (isGso) return s === "pending" || s === "pending-gso"
        if (isBac)
          return (
            s === "pending" ||
            s === "pending-gso" ||
            s === "pending-bac" ||
            s === "for-validation" ||
            s === "pre-validation"
          )
        return true
      }

      const parseDurationToMs = (durationStr: string) => {
        const s = String(durationStr || '').toLowerCase().trim();
        if (!s) return 0;
        const match = s.match(/^(\d+(?:\.\d+)?)\s*(day|days|hour|hours|hr|hrs|min|mins|minute|minutes|sec|secs|second|seconds)$/);
        if (!match) return 0;
        const value = parseFloat(match[1]);
        const unit = match[2];
        if (unit.startsWith('day')) return value * 24 * 60 * 60 * 1000;
        if (unit.startsWith('hour') || unit === 'hr' || unit === 'hrs') return value * 60 * 60 * 1000;
        if (unit.startsWith('min')) return value * 60 * 1000;
        if (unit.startsWith('sec')) return value * 1000;
        return 0;
      };

      const toWorkItems = (d: any) => {
        const subs = Array.isArray(d?.subDocuments) ? d.subDocuments : []
        const mainItem = {
          status: String(d?.status || ''),
          logs: Array.isArray(d?.logs) ? (d.logs as any[]) : [],
        }
        const subItems = subs.map((s: any) => ({
          status: String(s?.status || ''),
          logs: Array.isArray(s?.logs) ? (s.logs as any[]) : [],
        }))
        return [mainItem, ...subItems]
      }

      const items = docs.flatMap(toWorkItems)

      const scoped = items.filter((it) => {
        if (isTerminalStatus(String(it?.status || ""))) return false
        if (isInOfficeScope(String(it?.status || ""))) return true
        // Fallback: check if the last transfer log points to this office
        // (handles reprocessed docs whose status field may be stale)
        const rawLogs = Array.isArray(it?.logs) ? it.logs : []
        for (let i = rawLogs.length - 1; i >= 0; i--) {
          const label = String(rawLogs[i]?.label || "").trim().toLowerCase()
          if (label.startsWith("transferred to")) {
            const after = label.slice("transferred to".length).trim()
            const match = after.match(/^([^(:]+)/)
            const dest = String(match ? match[1] : after).trim()
            return officeMatches(dest, officeLower)
          }
        }
        return false
      })

      const pending = scoped.filter((it) => {
        if (!hasTransferredToOfficeLogs(it.logs, officeLower)) return false
        if (hasReceivedForOfficeLogs(it.logs, officeLower)) return false
        return true
      }).length

      // Ongoing should only include items that are CURRENTLY in this office's queue:
      // last transfer destination is this office AND the item has been received after that transfer.
      const ongoingItems = scoped.filter((it) =>
        hasTransferredToOfficeLogs(it.logs, officeLower) && hasReceivedForOfficeLogs(it.logs, officeLower)
      )
      const ongoing = ongoingItems.length

      let exceededCount = 0
      ongoingItems.forEach((it) => {
        const logs = Array.isArray(it.logs) ? [...it.logs].reverse() : []
        const latestMovementLog = logs.find(l => {
          const lbl = String(l?.label || '').toLowerCase()
          return lbl.startsWith('received') ||
            lbl.startsWith('transferred') ||
            lbl.startsWith('approved') ||
            lbl.startsWith('completed') ||
            lbl.includes('returned') ||
            lbl.startsWith('discontinued')
        })

        if (latestMovementLog && String(latestMovementLog.label || '').toLowerCase().startsWith('received')) {
          const offKey = String(latestMovementLog.byOffice || '').trim().toUpperCase()
          const lbl = String(latestMovementLog.label || '')
          const taskName = (() => {
            const m1 = lbl.match(/received\s*(?:for\s*)?(.*)$/i)
            if (m1?.[1]) return m1[1].trim()
            const m2 = lbl.match(/\(([^)]+)\)\s*$/)
            return m2?.[1] ? m2[1].trim() : ''
          })()

          if (offKey && taskName) {
            const officeTasks = transferTasksByOffice[offKey] || []
            const task = officeTasks.find(t =>
              String(t?.task || '').trim().toLowerCase() === taskName.toLowerCase()
            )
            if (task?.duration) {
              const ms = parseDurationToMs(task.duration)
              const start = new Date(String(latestMovementLog.createdAt || '')).getTime()
              if (ms > 0 && Number.isFinite(start)) {
                if (Date.now() > (start + ms)) exceededCount++
              }
            }
          }
        }
      })

      setStats({ pending, ongoing, exceeded: exceededCount })
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard")
    } finally {
      setLoading(false)
    }
  }, [officeLabel, officeLower, isGso, isBac, isBudget, isPto])

  // Real-time updates handler
  const handleDocumentChange = useCallback(() => {
    void loadStats()
  }, [loadStats])

  // Initialize Socket.IO for real-time updates
  useDocumentSocket(
    {
      userId: officeLabel,
      office: officeLabel,
      role: 'procurement',
    },
    handleDocumentChange
  )

  const title = useMemo(() => {
    if (isGso) return "Dashboard - GSO"
    if (isBac) return "Dashboard - BAC"
    if (isBudget) return "Dashboard - Budget"
    if (isPto) return "Dashboard - PTO"
    return "Dashboard"
  }, [isBac, isBudget, isGso, isPto])

  useEffect(() => {
    loadStats()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [officeLabel])

  return (
    <div className="w-full space-y-5">
      <PageHeader title={title} description="Documents assigned to your office, updated in real time." />

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Pending"
          icon={Inbox}
          tone="primary"
          loading={loading}
          value={stats.pending}
          flag={stats.pending > 0 ? "to receive" : undefined}
          hint="Transferred here, not yet received"
        />
        <StatCard
          label="Ongoing"
          icon={Loader}
          tone="success"
          loading={loading}
          value={stats.ongoing}
          hint="Received and in progress"
        />
        {typeof reviewBadge === "number" ? (
          <StatCard
            label="For review"
            icon={ClipboardCheck}
            tone="danger"
            value={reviewBadge}
            flag={reviewBadge > 0 ? "action needed" : undefined}
            hint="Waiting for your review or approval"
          />
        ) : null}
        <StatCard
          label="Exceeded"
          icon={Clock4}
          tone="warning"
          loading={loading}
          value={stats.exceeded}
          hint="Past their task duration"
        />
      </div>
    </div>
  )
}

type ProcurementDashboardPageProps = {
  onLogout: () => void
  user?: {
    username: string
    role: string
    fullName?: string
    office?: string
  }
}

export default function ProcurementDashboardPage({ onLogout, user }: ProcurementDashboardPageProps) {
  type ProcurementRoute =
    | "dashboard"
    | "my-documents"
    | "all-documents"
    | "review"
    | "reports"
    | "history"
    | "recently-transferred"
    | "account-settings"

  const [route, setRoute] = useState<ProcurementRoute>("dashboard")
  const [dashboardCount, setDashboardCount] = useState(0)
  const [reviewCount, setReviewCount] = useState(0)
  const [refreshTick, setRefreshTick] = useState(0)
  const [officePrivileges, setOfficePrivileges] = useState<string[]>([])
  const [historyView, setHistoryView] = useState<"received-transfer" | "approvals">("received-transfer")

  const mobileRouteLabel =
    route === "dashboard"
      ? "Dashboard"
      : route === "my-documents"
        ? "Office Requests"
        : route === "all-documents"
          ? "All Documents"
          : route === "review"
            ? "Review"
            : route === "reports"
              ? "Reports"
              : route === "history"
                ? "History"
                : route === "recently-transferred"
                  ? "Recently Transferred"
                  : "Account Settings"

  const navOfficeLower = String(user?.office || "").toLowerCase()
  const navIsGso = navOfficeLower.includes("gso") || navOfficeLower.includes("general services") || navOfficeLower.includes("pgso")
  const navIsBac = navOfficeLower.includes("bac") || navOfficeLower.includes("bids") || navOfficeLower.includes("awards")
  const navIsBudget = navOfficeLower.includes("budget")
  const navIsPto = navOfficeLower.includes("pto") || navOfficeLower.includes("treasurer")

  // All procurement offices follow the same flow, privileges determine access
  const isProcurementOffice = navIsGso || navIsBac || navIsBudget || navIsPto || user?.role === "procurement"

  const hasPrivilege = (name: string) => {
    const needle = String(name || "").trim().toLowerCase()
    if (!needle) return false
    return officePrivileges.some((p) => String(p || "").trim().toLowerCase() === needle)
  }


  const canUseReview = isProcurementOffice && hasPrivilege("Request Approval")
  const canSeeApprovalsHistory = isProcurementOffice

  useEffect(() => {
    if (!canSeeApprovalsHistory && historyView === "approvals") {
      setHistoryView("received-transfer")
    }
  }, [canSeeApprovalsHistory, historyView])

  useEffect(() => {
    if (!user?.office) {
      setOfficePrivileges([])
      return
    }

    ; (async () => {
      try {
        const token = localStorage.getItem("token")
        const response = await fetch(`${API_URL}/offices`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) return
        const data = (await response.json()) as {
          offices?: Array<{ name?: string; privileges?: string[] }>
        }
        const offices = Array.isArray(data?.offices) ? data.offices : []

        const currentName = String(user.office || "").trim().toLowerCase()
        const matched = offices.find((o) => String(o?.name || "").trim().toLowerCase() === currentName)
        if (matched && Array.isArray(matched.privileges)) {
          setOfficePrivileges(matched.privileges.map((p) => String(p)))
        } else {
          setOfficePrivileges([])
        }
      } catch {
        setOfficePrivileges([])
      }
    })()
  }, [user?.office])


  useEffect(() => {
    if (!canUseReview && route === "review") {
      setRoute("dashboard")
    }
  }, [canUseReview, route])

  useEffect(() => {
    if (!user?.office) {
      setReviewCount(0)
      return
    }

    let cancelled = false

    const compute = async () => {
      try {
        const token = localStorage.getItem("token")
        const response = await fetch(`${API_URL}/documents`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) return

        const data = (await response.json()) as { documents?: any[] }
        const docs = Array.isArray(data?.documents) ? data.documents : []

        const officeLower = String(user?.office || "").trim().toLowerCase()

        const isGsoOffice = navIsGso
        const isBacOffice = navIsBac
        const isBudgetOffice = navIsBudget
        const isPtoOffice = navIsPto

        const matchesStatusForOffice = (rawStatus: string) => {
          const s = String(rawStatus || "").trim().toLowerCase()
          // Keep 'for-revision' to allow back-and-forth review
          if (isGsoOffice) return s === "pending" || s === "pending-gso" || s === "for-revision"
          if (isBacOffice)
            return (
              s === "pending" ||
              s === "pending-gso" ||
              s === "pending-bac" ||
              s === "for-validation" ||
              s === "pre-validation" ||
              s === "for-revision"
            )
          if (isBudgetOffice) return s === "in-budget" || s === "for-revision"
          if (isPtoOffice) return s === "in-pto" || s === "for-revision"
          return s === "pending" || s === "pending-gso" || s === "pending-bac" || s === "for-revision"
        }

        const hasApprovalLogByCurrentOffice = (rawLogs: any[]) => {
          return hasApprovalLogByOffice({ logs: rawLogs }, officeLower)
        }

        const isTerminalStatus = (statusRaw: string) => {
          const statusLower = String(statusRaw || "").toLowerCase()
          return (
            statusLower === "completed" ||
            statusLower === "returned" ||
            statusLower === "discontinued" ||
            statusLower === "cancelled" ||
            statusLower === "canceled"
          )
        }

        const isInOfficeScope = (statusRaw: string) => {
          const s = String(statusRaw || "").toLowerCase()
          if (isBudgetOffice) return s === "in-budget"
          if (isPtoOffice) return s === "in-pto"
          if (isGsoOffice) return s === "pending" || s === "pending-gso"
          if (isBacOffice)
            return (
              s === "pending" ||
              s === "pending-gso" ||
              s === "pending-bac" ||
              s === "for-validation" ||
              s === "pre-validation"
            )
          return true
        }

        const toWorkItems = (d: any) => {
          const subs = Array.isArray(d?.subDocuments) ? d.subDocuments : []
          const mainItem = {
            status: String(d?.status || ''),
            logs: Array.isArray(d?.logs) ? (d.logs as any[]) : [],
          }
          const subItems = subs.map((s: any) => ({
            status: String(s?.status || ''),
            logs: Array.isArray(s?.logs) ? (s.logs as any[]) : [],
          }))
          return [mainItem, ...subItems]
        }

        const allItems = docs.flatMap(toWorkItems)
        const scopedItems = allItems.filter((it) => {
          if (isTerminalStatus(String(it?.status || ""))) return false
          if (isInOfficeScope(String(it?.status || ""))) return true
          const rawLogs = Array.isArray(it?.logs) ? it.logs : []
          for (let i = rawLogs.length - 1; i >= 0; i--) {
            const label = String(rawLogs[i]?.label || "").trim().toLowerCase()
            if (label.startsWith("transferred to")) {
              const after = label.slice("transferred to".length).trim()
              const match = after.match(/^([^(:]+)/)
              const dest = String(match ? match[1] : after).trim()
              return officeMatches(dest, officeLower)
            }
          }
          return false
        })

        const dashboardActiveCount = scopedItems.filter((it) => {
          return hasTransferredToOfficeLogs(it.logs, officeLower)
        }).length

        const rCount = docs.filter((d: any) => {
          const parentStatusLower = String(d?.status || "").trim().toLowerCase()
          const allowedParentStatuses = new Set([
            "pending",
            "pending-gso",
            "pending-bac",
            "for-validation",
            "pre-validation",
            "for-revision",
            "reprocessed",
          ])
          if (!allowedParentStatuses.has(parentStatusLower)) return false

          const isForApproval = (() => {
            if (matchesStatusForOffice(d?.status || "pending")) return true

            if (Array.isArray(d?.subDocuments)) {
              if (d.subDocuments.some((sub: any) => matchesStatusForOffice(sub?.status || "pending"))) return true
            }
            // Fallback: for budget/pto, allow transfer-log based inclusion if status is stale
            if (isBudgetOffice || isPtoOffice) {
              const mainLogs = Array.isArray(d?.logs) ? d.logs : []
              const targetOffice = isBudgetOffice ? "budget" : "pto"
              for (let i = mainLogs.length - 1; i >= 0; i--) {
                const label = String(mainLogs[i]?.label || "").trim().toLowerCase()
                if (label.startsWith("transferred to")) {
                  const after = label.slice("transferred to".length).trim()
                  const match = after.match(/^([^(:]+)/)
                  const dest = String(match ? match[1] : after).trim().toLowerCase()
                  return dest === targetOffice || dest.includes(targetOffice)
                }
              }
            }
            return false
          })()

          if (!isForApproval) return false

          const mainLogs = Array.isArray(d?.logs) ? d.logs : []
          // Exclude already approved/returned by this office.
          // This helper also treats end-user remarks / re-transfer as resetting the cycle.
          if (hasApprovalLogByOffice({ logs: mainLogs }, officeLower)) return false

          return true
        }).length

        if (!cancelled) {
          setDashboardCount(dashboardActiveCount)
          setReviewCount(rCount)
        }
      } catch {
        if (!cancelled) {
          setDashboardCount(0)
          setReviewCount(0)
        }
      }
    }

    compute()
    const id = window.setInterval(compute, 60000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [route, user?.office, navIsGso, navIsBac, navIsBudget, navIsPto, refreshTick])

  useDocumentSocket(
    {
      userId: user?.username || "procurement",
      office: user?.office || "ADMIN",
      role: user?.role || "procurement",
    },
    useCallback(() => {
      setRefreshTick((t) => t + 1)
    }, [])
  )

  const sections: NavSection<ProcurementRoute>[] = [
    {
      label: "Queue",
      items: [
        { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, badge: dashboardCount },
        { id: "review", label: "Review", icon: ClipboardCheck, badge: reviewCount, hidden: !canUseReview },
        { id: "recently-transferred", label: "Recently Transferred", icon: FileText },
        { id: "history", label: "History", icon: Clock3 },
      ],
    },
    {
      label: "Documents",
      items: [
        // Every procurement user (including approvers) can file their own office's requests.
        { id: "my-documents", label: "Office Requests", icon: FileStack },
        { id: "all-documents", label: "All Documents", icon: FolderSearch },
        { id: "reports", label: "Reports", icon: BarChart3 },
      ],
    },
    {
      label: "Account",
      items: [{ id: "account-settings", label: "Account Settings", icon: Settings }],
    },
  ]

  return (
    <AppShell
      sections={sections}
      active={route}
      onNavigate={setRoute}
      onLogout={onLogout}
      roleLabel={user?.office || "Procurement"}
      userName={user?.fullName || user?.username}
      userMeta={user?.office}
    >
      {route === "dashboard" ? (
        <div className="w-full space-y-6">
          <ProcurementMyDashboard officeLabel={user?.office || ""} reviewCount={canUseReview ? reviewCount : undefined} />

          <div className="space-y-3">
            <ReceivedTransferPage officePrivileges={officePrivileges} transferredToOfficeOnly />
          </div>
        </div>
      ) : route === "my-documents" ? (
        <UserDocuments hideReviewLogsButton />
      ) : route === "all-documents" ? (
        <div className="w-full">
          <AllDocumentsPage title="All Documents" readOnly officePrivileges={officePrivileges} />
        </div>
      ) : route === "review" ? (
        <div className="w-full">
          {canUseReview ? (
            <ApprovalsPage
              title="Review"
              actionMode="logsOnly"
              logsOnlyActionMode="reviewLogsOnly"
              officePrivileges={officePrivileges}
              excludeApprovalProcessed
              restrictToCurrentOfficeScope
            />
          ) : (
            <ProcurementReviewPage officePrivileges={officePrivileges} />
          )}
        </div>
      ) : route === "reports" ? (
        <OfficeReportsPage variant="procurement" officeLabel={user?.office} />
      ) : route === "history" ? (
        <div className="w-full space-y-4">
          <Tabs value={historyView} onValueChange={(v) => setHistoryView(v as typeof historyView)}>
            <TabsList>
              <TabsTrigger value="received-transfer">Received / Transfer</TabsTrigger>
              {isProcurementOffice && hasPrivilege("Request Approval") ? (
                <TabsTrigger value="approvals">Approvals</TabsTrigger>
              ) : null}
            </TabsList>
          </Tabs>

          {historyView === "approvals" && isProcurementOffice && hasPrivilege("Request Approval") ? (
            <ProcurementReviewPage officePrivileges={officePrivileges} />
          ) : (
            <ApprovalsPage
              title="Received / Transfer History"
              actionMode="logsOnly"
              logsOnlyActionMode="viewOnly"
              filterReceivedOnly
              requireTransferLog
              officePrivileges={officePrivileges}
            />
          )}
        </div>
      ) : route === "recently-transferred" ? (
        <div className="w-full">
          <ProcurementRecentlyTransferred officePrivileges={officePrivileges} />
        </div>
      ) : (
        <UserProfile user={user} />
      )}
    </AppShell>
  )
}
