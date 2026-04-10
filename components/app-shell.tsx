"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import {
  LayoutDashboard,
  Package,
  ClipboardList,
  Users,
  LogOut,
  Moon,
  Sun,
  Menu,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import type { SessionPayload } from "@/lib/auth/session"
import { logoutAction } from "@/app/login/actions"
import { cn } from "@/lib/utils"
import { useState } from "react"
import { QrScannerFab } from "@/components/qr-scanner-fab"

type NavItem = {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  adminOnly?: boolean
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/assets", label: "Tài sản", icon: Package },
  { href: "/campaigns", label: "Đợt kiểm kê", icon: ClipboardList },
  { href: "/users", label: "Người dùng", icon: Users, adminOnly: true },
]

function NavList({
  session,
  onNavigate,
}: {
  session: SessionPayload
  onNavigate?: () => void
}) {
  const pathname = usePathname()
  const items = NAV.filter((n) => !n.adminOnly || session.role === "admin")
  return (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((it) => {
        const Icon = it.icon
        const active =
          pathname === it.href || pathname.startsWith(it.href + "/")
        return (
          <Link
            key={it.href}
            href={it.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {it.label}
          </Link>
        )
      })}
    </nav>
  )
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label="Toggle theme"
    >
      <Sun className="h-4 w-4 dark:hidden" />
      <Moon className="h-4 w-4 hidden dark:block" />
    </Button>
  )
}

function UserBox({ session }: { session: SessionPayload }) {
  return (
    <div className="p-3 border-t">
      <div className="flex items-center gap-3 mb-3">
        <Avatar className="h-9 w-9">
          <AvatarFallback>
            {session.name.slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium truncate">{session.name}</div>
          <Badge variant="secondary" className="text-[10px] mt-0.5">
            {session.role === "admin" ? "Quản trị" : "Kiểm kê viên"}
          </Badge>
        </div>
      </div>
      <form action={logoutAction}>
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          type="submit"
        >
          <LogOut className="h-3.5 w-3.5 mr-2" />
          Đăng xuất
        </Button>
      </form>
    </div>
  )
}

export function AppShell({
  session,
  children,
}: {
  session: SessionPayload
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="min-h-dvh flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col border-r bg-card">
        <div className="p-4 border-b">
          <h2 className="font-bold">Kiểm kê</h2>
          <p className="text-xs text-muted-foreground">Quản lý tài sản QR</p>
        </div>
        <div className="flex-1 overflow-y-auto">
          <NavList session={session} />
        </div>
        <UserBox session={session} />
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b flex items-center gap-2 px-4 sticky top-0 bg-background/80 backdrop-blur z-10">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-72 flex flex-col">
              <SheetTitle className="p-4 border-b text-left">
                Kiểm kê
              </SheetTitle>
              <div className="flex-1 overflow-y-auto">
                <NavList session={session} onNavigate={() => setOpen(false)} />
              </div>
              <UserBox session={session} />
            </SheetContent>
          </Sheet>
          <div className="flex-1" />
          <ThemeToggle />
        </header>
        <main className="flex-1 overflow-auto">{children}</main>
      </div>
      <QrScannerFab />
    </div>
  )
}
