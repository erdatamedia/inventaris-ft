"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

type NotificationItem = {
  id: number;
  number: string;
  title: string;
  division: string;
  status: string;
};

type NotificationState = {
  count: number;
  items: NotificationItem[];
  refresh: () => void;
  markSeen: () => void;
};

const NotificationContext = createContext<NotificationState | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);

  const refresh = useCallback(() => {
    fetch("/api/notifications/summary", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        setCount(data.count ?? 0);
        setItems(data.items ?? []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 30_000);
    return () => clearInterval(interval);
  }, [refresh]);

  const markSeen = useCallback(() => {
    fetch("/api/notifications/mark-seen", { method: "POST" }).then(() => {
      setCount(0);
    });
  }, []);

  return (
    <NotificationContext.Provider value={{ count, items, refresh, markSeen }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}
