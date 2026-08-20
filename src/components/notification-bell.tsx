"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNotifications } from "@/components/notification-provider";
import type { CurrentUser } from "@/lib/auth-server";

const statusLabel: Record<string, string> = {
  SUBMITTED: "Menunggu keputusan Anda",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
};

export function NotificationBell({ role }: { role: CurrentUser["role"] }) {
  const { count, items, markSeen, refresh } = useNotifications();
  const [open, setOpen] = useState(false);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      refresh();
      if (count > 0) markSeen();
    }
  }

  return (
    <div className="relative">
      <Button variant="ghost" size="icon" onClick={toggle} aria-label="Notifikasi">
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full bg-destructive text-white text-[10px] leading-4 text-center">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </Button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-md border bg-background shadow-lg z-50">
            <div className="px-3 py-2 border-b text-sm font-medium">
              {role === "wd2" ? "Ajuan menunggu keputusan" : "Keputusan ajuan terbaru"}
            </div>
            <div className="max-h-80 overflow-y-auto divide-y">
              {items.length === 0 ? (
                <div className="px-3 py-4 text-sm text-muted-foreground text-center">
                  Tidak ada notifikasi baru.
                </div>
              ) : (
                items.map((it) => (
                  <Link
                    key={it.id}
                    href="/proposals"
                    onClick={() => setOpen(false)}
                    className="block px-3 py-2.5 text-sm hover:bg-muted"
                  >
                    <div className="font-medium">{it.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {it.number} · {it.division} · {statusLabel[it.status] || it.status}
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
