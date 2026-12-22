import { Bell, BellOff, CheckCheck, Undo2, TriangleAlert } from "lucide-react"
import { useEffect, useState, useSyncExternalStore } from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  clearNotifications,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
  type AppNotification,
} from "@/lib/notificationCenter"
import { cn } from "@/lib/utils"

function timeAgo(ms: number, now: number): string {
  const diff = Math.max(0, now - ms)
  const min = Math.floor(diff / 60000)
  if (min < 1) return "Just now"
  if (min < 60) return `${min} min ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} hr${hr === 1 ? "" : "s"} ago`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day} day${day === 1 ? "" : "s"} ago`
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

function NotificationRow({ item, now }: { item: AppNotification; now: number }) {
  const Icon = item.variant === "returned" ? Undo2 : item.variant === "warning" ? TriangleAlert : Bell
  return (
    <button
      type="button"
      onClick={() => markNotificationRead(item.id)}
      className={cn(
        "flex w-full gap-3 rounded-md px-3 py-2.5 text-left transition hover:bg-muted",
        !item.read && "bg-primary/5",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full",
          item.variant === "returned"
            ? "bg-destructive/10 text-destructive"
            : item.variant === "warning"
              ? "bg-amber-500/10 text-amber-600"
              : "bg-primary/10 text-primary",
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className={cn("text-sm break-words", item.read ? "font-normal" : "font-semibold")}>{item.title}</span>
          {!item.read ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" /> : null}
        </span>
        {item.message ? (
          <span className="mt-0.5 block text-xs text-muted-foreground break-words line-clamp-3">{item.message}</span>
        ) : null}
        <span className="mt-1 block text-[11px] text-muted-foreground/80">
          {item.trackingNo ? `#${item.trackingNo} · ` : ""}
          {timeAgo(item.createdAt, now)}
        </span>
      </span>
    </button>
  )
}

export function NotificationBell() {
  const items = useSyncExternalStore(subscribeNotifications, getNotifications)
  const unread = items.filter((n) => !n.read).length
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  // Refresh the "x min ago" labels while the list is open.
  useEffect(() => {
    if (!open) return
    const id = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(id)
  }, [open])

  const onOpenChange = (next: boolean) => {
    if (next) setNow(Date.now())
    setOpen(next)
  }

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-muted-foreground"
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        >
          <Bell className="size-4.5" />
          {unread > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(380px,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
          <span className="text-sm font-semibold">Notifications</span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={unread === 0}
              onClick={markAllNotificationsRead}
            >
              <CheckCheck className="size-3.5" />
              Mark all read
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
              disabled={items.length === 0}
              onClick={clearNotifications}
            >
              Clear
            </Button>
          </div>
        </div>
        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-muted-foreground">
            <BellOff className="size-6 opacity-60" />
            No notifications yet. Updates on your documents will show here.
          </div>
        ) : (
          <div className="max-h-[min(70vh,480px)] overflow-y-auto overscroll-contain p-1">
            {items.map((item) => (
              <NotificationRow key={item.id} item={item} now={now} />
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
