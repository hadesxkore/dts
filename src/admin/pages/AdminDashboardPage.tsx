import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronDown,
  CircleSlash,
  Clock4,
  FileCheck2,
  Files,
  LayoutDashboard,
  Loader,
  Settings,
} from "lucide-react"
import { useEffect, useState } from "react"
import ApprovalsPage from "./ApprovalsPage"
import AllDocumentsPage from "./AllDocumentsPage"
import OfficesPage from "./OfficesPage"
import ReportsPage from "./ReportsPage"
import SettingsPage from "./SettingsPage"
import OverduePage from "./OverduePage"
import API_URL, { apiFetch } from "../../lib/apiFetch"
import { AppShell, type NavSection } from "@/components/layout/AppShell"
import { PageHeader } from "@/components/layout/PageHeader"
import { StatCard } from "@/components/layout/StatCard"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

type OfficeSummary = {
  name: string
  inTransit: number
  onProcess: number
  ongoing: number
  accomplished: number
  discontinued: number
  exceeded: number
}

type DashboardStats = {
  ongoing: number
  accomplished: number
  discontinued: number
  exceeded: number
  officeSummary: OfficeSummary[]
}

type AdminDashboardPageProps = {
  onLogout: () => void
}

type SystemAdminRoute =
  | "dashboard"
  | "approvals"
  | "all-documents"
  | "offices"
  | "reports"
  | "settings"
  | "overdue"

function readStoredUser(): { fullName?: string; username?: string; role?: string } {
  try {
    const raw = localStorage.getItem("user") || sessionStorage.getItem("user")
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export default function AdminDashboardPage({ onLogout }: AdminDashboardPageProps) {
  const [route, setRoute] = useState<SystemAdminRoute>("dashboard")
  const [showTable, setShowTable] = useState(true)
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [me] = useState(readStoredUser)

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await apiFetch(`${API_URL}/documents/stats`)
        if (res.ok) {
          const data = await res.json()
          setStats(data)
        }
      } catch (err) {
        console.error("Failed to fetch stats:", err)
      } finally {
        setStatsLoading(false)
      }
    }
    fetchStats()
  }, [])

  const sections: NavSection<SystemAdminRoute>[] = [
    {
      label: "Documents",
      items: [
        { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
        { id: "approvals", label: "Approvals", icon: FileCheck2 },
        { id: "all-documents", label: "All Documents", icon: Files },
        { id: "overdue", label: "Overdue", icon: AlertTriangle, tone: "warning" },
      ],
    },
    {
      label: "Administration",
      items: [
        { id: "offices", label: "Offices", icon: Building2 },
        { id: "reports", label: "Reports", icon: BarChart3 },
        { id: "settings", label: "Settings", icon: Settings },
      ],
    },
  ]

  const firstName = String(me.fullName || me.username || "").split(" ")[0]

  return (
    <AppShell
      sections={sections}
      active={route}
      onNavigate={setRoute}
      onLogout={onLogout}
      roleLabel="System Administrator"
      userName={me.fullName || me.username || "Administrator"}
      userMeta={me.role === "superadmin" ? "Super admin" : "Admin"}
    >
      {route === "approvals" ? (
        <ApprovalsPage />
      ) : route === "offices" ? (
        <OfficesPage />
      ) : route === "reports" ? (
        <ReportsPage />
      ) : route === "all-documents" ? (
        <AllDocumentsPage />
      ) : route === "overdue" ? (
        <OverduePage />
      ) : route === "settings" ? (
        <SettingsPage />
      ) : (
        <div className="space-y-8">
          <PageHeader
            title={firstName ? `Good day, ${firstName}` : "Overview"}
            description="Here's where documents stand across every office."
            actions={
              <Button variant="outline" size="sm" onClick={() => setRoute("overdue")}>
                <AlertTriangle />
                View overdue
              </Button>
            }
          />

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Ongoing"
              icon={Loader}
              tone="primary"
              loading={statsLoading}
              value={stats?.ongoing.toLocaleString() ?? "0"}
              hint="Currently being routed"
            />
            <StatCard
              label="Completed"
              icon={CheckCircle2}
              tone="success"
              loading={statsLoading}
              value={stats?.accomplished.toLocaleString() ?? "0"}
              hint="Closed out successfully"
            />
            <StatCard
              label="Discontinued"
              icon={CircleSlash}
              tone="danger"
              loading={statsLoading}
              value={stats?.discontinued.toLocaleString() ?? "0"}
              hint="Cancelled or withdrawn"
            />
            <StatCard
              label="Exceeded"
              icon={Clock4}
              tone="warning"
              loading={statsLoading}
              value={stats?.exceeded?.toLocaleString() ?? "0"}
              hint="Past their task duration"
              flag={stats && stats.exceeded > 0 ? "Needs attention" : undefined}
            />
          </section>

          <Card className="gap-0 overflow-hidden py-0 shadow-xs">
            <CardHeader className="border-b py-5 [.border-b]:pb-5">
              <CardTitle>By office</CardTitle>
              <CardDescription>Status counts for each office.</CardDescription>
              <CardAction>
                <Button variant="ghost" size="sm" onClick={() => setShowTable(!showTable)}>
                  {showTable ? "Collapse" : "Expand"}
                  <ChevronDown className={cn("transition-transform", showTable && "rotate-180")} />
                </Button>
              </CardAction>
            </CardHeader>

            {showTable ? (
              <CardContent className="px-0">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="pl-6">Office</TableHead>
                      <TableHead className="text-right">Ongoing</TableHead>
                      <TableHead className="text-right">Completed</TableHead>
                      <TableHead className="text-right">Discontinued</TableHead>
                      <TableHead className="pr-6 text-right">Exceeded</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {statsLoading ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                          Loading…
                        </TableCell>
                      </TableRow>
                    ) : stats?.officeSummary && stats.officeSummary.length > 0 ? (
                      stats.officeSummary.map((office) => (
                        <TableRow key={office.name}>
                          <TableCell className="pl-6 font-medium">{office.name}</TableCell>
                          <TableCell className="text-right">{office.ongoing}</TableCell>
                          <TableCell className="text-right">{office.accomplished}</TableCell>
                          <TableCell className="text-right">
                            {office.discontinued > 0 ? (
                              <span className="text-destructive">{office.discontinued}</span>
                            ) : (
                              <span className="text-muted-foreground">0</span>
                            )}
                          </TableCell>
                          <TableCell className="pr-6 text-right">
                            {office.exceeded > 0 ? (
                              <span className="inline-flex min-w-7 justify-center rounded-md bg-warning/12 px-1.5 py-0.5 font-medium text-warning">
                                {office.exceeded}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">0</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                          No data available
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            ) : null}
          </Card>
        </div>
      )}
    </AppShell>
  )
}
