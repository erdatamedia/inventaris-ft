"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sun, Moon, LogOut, Menu, KeyRound, ChevronDown } from "lucide-react";
import { useTheme } from "next-themes";
import { usePathname, useRouter } from "next/navigation";
import type { CurrentUser } from "@/lib/auth-server";
import { NotificationBell } from "@/components/notification-bell";
import { ChangePasswordModal } from "@/components/change-password-button";
import { useSidebar } from "@/components/sidebar-provider";

export function Topbar({ user }: { user: CurrentUser }) {
  const { theme, setTheme, systemTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { toggle: toggleSidebar } = useSidebar();

  useEffect(() => setMounted(true), []);

  const isDark =
    mounted && (theme === "dark" || (theme === "system" && systemTheme === "dark"));

  function toggleTheme() {
    setTheme(isDark ? "light" : "dark");
  }

  const segments = pathname.split("/").filter(Boolean);
  const last = segments[segments.length - 1] || "";
  let title = "Dashboard";
  if (last && last !== "dashboard") {
    title = last.charAt(0).toUpperCase() + last.slice(1);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const roleLabel = user.role === "wd2" ? "WD 2 Fakultas Teknik" : `Admin ${user.division}`;
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <header className="h-14 border-b bg-background/80 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between px-4">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleSidebar}
          aria-label="Buka menu"
          className="md:hidden"
        >
          <Menu size={20} />
        </Button>
        <div className="font-semibold text-base">{title}</div>
      </div>
      <div className="flex items-center gap-2">
        <NotificationBell role={user.role} />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-md py-1 pl-1 pr-2 hover:bg-accent transition-colors">
              <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                {initial}
              </span>
              <span className="hidden sm:block text-left leading-tight">
                <span className="block text-sm font-medium">{user.name}</span>
                <span className="block text-xs text-muted-foreground">{roleLabel}</span>
              </span>
              <ChevronDown size={14} className="text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <span className="block font-medium">{user.name}</span>
              <span className="block text-xs font-normal text-muted-foreground">{roleLabel}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={toggleTheme}>
              {isDark ? <Sun /> : <Moon />}
              {isDark ? "Mode Terang" : "Mode Gelap"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setPasswordOpen(true)}>
              <KeyRound />
              Ganti Password
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={logout}>
              <LogOut />
              Keluar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ChangePasswordModal open={passwordOpen} onOpenChange={setPasswordOpen} />
    </header>
  );
}
