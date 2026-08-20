"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Boxes,
  Wrench,
  Activity,
  FileText,
  LayoutGrid,
  Users,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useNotifications } from "@/components/notification-provider";
import { useSidebar } from "@/components/sidebar-provider";

const menus = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, roles: ["admin", "wd2"] },
  { href: "/inventory", label: "Inventory", icon: Boxes, roles: ["admin", "wd2"] },
  { href: "/catalog", label: "Katalog", icon: LayoutGrid, roles: ["admin", "wd2"] },
  { href: "/maintenance", label: "Maintenance", icon: Wrench, roles: ["admin", "wd2"] },
  { href: "/proposals", label: "Ajuan", icon: FileText, roles: ["admin", "wd2"] },
  { href: "/monitoring", label: "Monitoring", icon: Activity, roles: ["admin", "wd2"] },
  { href: "/users", label: "Pengguna", icon: Users, roles: ["wd2"] },
];

export function Sidebar({ role }: { role: "admin" | "wd2" }) {
  const pathname = usePathname();
  const { count } = useNotifications();
  const { open, setOpen, collapsed, toggleCollapsed } = useSidebar();
  const items = menus.filter((m) => m.roles.includes(role));

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 md:hidden animate-in fade-in duration-200"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={`bg-sidebar text-sidebar-foreground p-3 fixed inset-y-0 left-0 z-50 transition-all duration-300 ease-out md:static flex flex-col w-64 ${
          open ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        } ${collapsed ? "md:w-[68px]" : "md:w-64"}`}
      >
        <div className={`flex items-center gap-2.5 px-1 py-3 ${collapsed ? "md:justify-center md:px-0" : ""}`}>
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Building2 size={18} />
          </div>
          <div className={`leading-tight min-w-0 ${collapsed ? "md:hidden" : ""}`}>
            <div className="text-sm font-semibold truncate">Inventaris FT</div>
            <div className="text-xs text-sidebar-foreground/60 truncate">Fakultas Teknik</div>
          </div>
        </div>

        <button
          onClick={toggleCollapsed}
          title={collapsed ? "Perluas menu" : "Kecilkan menu"}
          className={`hidden md:flex items-center gap-2.5 px-3 py-1.5 mb-2 rounded-lg text-xs text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors ${
            collapsed ? "justify-center px-0" : ""
          }`}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          {!collapsed && "Kecilkan menu"}
        </button>

        <nav className="space-y-1 flex-1">
          {items.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            const showBadge = href === "/proposals" && count > 0;
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                title={collapsed ? label : undefined}
                className={`relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                  collapsed ? "md:justify-center md:px-0" : ""
                } ${
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon size={18} className="shrink-0" />
                <span className={collapsed ? "md:hidden" : ""}>{label}</span>
                {showBadge && (
                  <span
                    className={`h-5 min-w-5 px-1.5 rounded-full bg-destructive text-white text-xs leading-5 text-center ${
                      collapsed
                        ? "md:absolute md:top-0.5 md:right-0.5 md:h-2 md:w-2 md:min-w-0 md:p-0"
                        : "ml-auto"
                    }`}
                  >
                    <span className={collapsed ? "md:hidden" : ""}>{count > 9 ? "9+" : count}</span>
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
