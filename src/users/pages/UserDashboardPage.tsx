import { BarChart3, FileStack, FolderSearch, Settings } from "lucide-react"
import OfficeReportsPage from "../../components/reports/OfficeReportsPage"
import { useEffect, useState } from "react"
import UserDocuments from "./UserDocuments"
import UserProfile from "./UserProfile"
import AllDocumentsPage from "../../admin/pages/AllDocumentsPage"
import API_URL from "../../lib/api"
import { AppShell, type NavSection } from "@/components/layout/AppShell"

type UserDashboardPageProps = {
  onLogout: () => void
  user?: {
    username: string
    role: string
    fullName?: string
    office?: string
  }
}

type UserRoute = "documents" | "all-documents" | "reports" | "profile"

export default function UserDashboardPage({ onLogout, user }: UserDashboardPageProps) {
  const [route, setRoute] = useState<UserRoute>("documents")
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [officePrivileges, setOfficePrivileges] = useState<string[]>([])

  const hasPrivilege = (name: string) => {
    const needle = String(name || "").trim().toLowerCase()
    if (!needle) return false
    return officePrivileges.some((p) => String(p || "").trim().toLowerCase() === needle)
  }



  useEffect(() => {
    if (!user?.office) {
      setOfficePrivileges([])
      return
    }

    ;(async () => {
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




  const sections: NavSection<UserRoute>[] = [
    {
      label: "Menu",
      items: [
        { id: "documents", label: "Office Requests", icon: FileStack },
        { id: "all-documents", label: "All Documents", icon: FolderSearch },
        { id: "reports", label: "Reports", icon: BarChart3 },
        { id: "profile", label: "Account Settings", icon: Settings },
      ],
    },
  ]

  return (
    <AppShell
      sections={sections}
      active={route}
      onNavigate={setRoute}
      onLogout={onLogout}
      roleLabel={user?.office || "End User"}
      userName={user?.fullName || user?.username}
      userMeta={user?.office}

    >
      {route === "all-documents" ? (
        <AllDocumentsPage title="All Documents" readOnly />
      ) : route === "reports" ? (
        <OfficeReportsPage variant="end-user" officeLabel={user?.office} />
      ) : route === "profile" ? (
        <UserProfile user={user} />
      ) : (
        <UserDocuments />
      )}
    </AppShell>
  )
}
