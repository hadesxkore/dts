import type { LucideIcon } from "lucide-react"
import { ChevronsUpDown, LogOut } from "lucide-react"
import type { ReactNode } from "react"

import { NotificationBell } from "@/components/NotificationBell"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

export type NavItem<T extends string> = {
  id: T
  label: string
  icon: LucideIcon
  badge?: number
  /** "warning" tints the item when active – used for Overdue. */
  tone?: "default" | "warning"
  hidden?: boolean
}

export type NavSection<T extends string> = {
  label: string
  items: NavItem<T>[]
}

type AppShellProps<T extends string> = {
  sections: NavSection<T>[]
  active: T
  onNavigate: (id: T) => void
  onLogout: () => void
  /** Caption under the product name, e.g. "System Administrator" or the office. */
  roleLabel: string
  userName?: string
  userMeta?: string
  /** Rendered on the right side of the top bar. */
  headerActions?: ReactNode
  children: ReactNode
  /** When true the content area adds no padding (page handles its own). */
  bare?: boolean
}

function initials(name?: string) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "U"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function Brand({ roleLabel }: { roleLabel: string }) {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg" className="pointer-events-none">
          <div className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border bg-card">
            <img src="/images/Bataan.png" alt="Province of Bataan seal" className="size-7 object-contain" />
          </div>
          <div className="grid min-w-0 leading-tight">
            <span className="truncate text-sm font-semibold text-sidebar-accent-foreground">
              Bataan DTS
            </span>
            <span className="truncate text-xs text-muted-foreground">{roleLabel}</span>
          </div>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

function UserMenu({
  userName,
  userMeta,
  onLogout,
}: {
  userName?: string
  userMeta?: string
  onLogout: () => void
}) {
  const { isMobile } = useSidebar()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-8 rounded-lg">
                <AvatarFallback className="rounded-lg bg-primary text-xs font-medium text-primary-foreground">
                  {initials(userName)}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium text-sidebar-accent-foreground">
                  {userName || "Signed in"}
                </span>
                {userMeta ? (
                  <span className="truncate text-xs text-muted-foreground">{userMeta}</span>
                ) : null}
              </div>
              <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={6}
          >
            <DropdownMenuLabel className="font-normal">
              <div className="grid text-sm leading-tight">
                <span className="truncate font-medium">{userName || "Signed in"}</span>
                {userMeta ? (
                  <span className="truncate text-xs text-muted-foreground">{userMeta}</span>
                ) : null}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onLogout}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

export function AppShell<T extends string>({
  sections,
  active,
  onNavigate,
  onLogout,
  roleLabel,
  userName,
  userMeta,
  headerActions,
  children,
  bare,
}: AppShellProps<T>) {
  const current = sections.flatMap((s) => s.items).find((i) => i.id === active)

  return (
    <TooltipProvider delayDuration={200}>
      <SidebarProvider>
        <Sidebar variant="inset" collapsible="icon">
          <SidebarHeader>
            <Brand roleLabel={roleLabel} />
          </SidebarHeader>

          <SidebarContent>
            {sections.map((section) => {
              const items = section.items.filter((i) => !i.hidden)
              if (items.length === 0) return null
              return (
                <SidebarGroup key={section.label}>
                  <SidebarGroupLabel>{section.label}</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu className="gap-0.5">
                      {items.map((item) => {
                        const isActive = item.id === active
                        const Icon = item.icon
                        return (
                          <SidebarMenuItem key={item.id}>
                            <SidebarMenuButton
                              isActive={isActive}
                              tooltip={item.label}
                              onClick={() => onNavigate(item.id)}
                              className={cn(
                                "data-[active=true]:bg-card data-[active=true]:shadow-xs data-[active=true]:ring-1 data-[active=true]:ring-border [&>svg]:text-muted-foreground data-[active=true]:[&>svg]:text-primary",
                                item.tone === "warning" &&
                                  "data-[active=true]:[&>svg]:text-warning",
                              )}
                            >
                              <Icon />
                              <span>{item.label}</span>
                            </SidebarMenuButton>
                            {item.badge && item.badge > 0 ? (
                              <SidebarMenuBadge className="rounded-md bg-primary text-[11px] text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground">
                                {item.badge > 99 ? "99+" : item.badge}
                              </SidebarMenuBadge>
                            ) : null}
                          </SidebarMenuItem>
                        )
                      })}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              )
            })}
          </SidebarContent>

          <SidebarFooter>
            <UserMenu userName={userName} userMeta={userMeta} onLogout={onLogout} />
          </SidebarFooter>
        </Sidebar>

        <SidebarInset className="min-w-0 md:peer-data-[variant=inset]:shadow-xs md:peer-data-[variant=inset]:ring-1 md:peer-data-[variant=inset]:ring-border">
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 rounded-t-xl border-b bg-card/95 px-4 lg:px-6">
            <SidebarTrigger className="-ml-1.5 text-muted-foreground" />
            <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden text-muted-foreground sm:inline">{roleLabel}</span>
              <span className="hidden text-muted-foreground/50 sm:inline">/</span>
              <span className="truncate font-medium">{current?.label ?? ""}</span>
            </nav>
            <div className="ml-auto flex items-center gap-2">
              {headerActions}
              <NotificationBell />
            </div>
          </header>

          <div className={cn("min-w-0 flex-1", !bare && "px-4 py-6 lg:px-8")}>{children}</div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
