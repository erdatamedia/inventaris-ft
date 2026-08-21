"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { Wrench, Package, ClipboardList, FileText } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ActivityLog = {
  id: number;
  division: string;
  entityType: "INVENTORY" | "TICKET" | "PROPOSAL";
  entityId: number | null;
  action: string;
  message: string;
  actorName?: string | null;
  createdAt?: string;
};

type AttentionItem = {
  id: number;
  itemCode: string;
  name: string;
  division: string;
  condition: string;
  conditionNote?: string | null;
};

const conditionColor: Record<string, string> = {
  Rusak: "bg-red-500/15 text-red-600 dark:text-red-400",
  "Perlu Upgrade": "bg-amber-500/15 text-amber-600 dark:text-amber-400",
};

const entityIcon: Record<ActivityLog["entityType"], typeof Package> = {
  INVENTORY: Package,
  TICKET: Wrench,
  PROPOSAL: FileText,
};

const entityLabel: Record<ActivityLog["entityType"], string> = {
  INVENTORY: "Inventaris",
  TICKET: "Maintenance",
  PROPOSAL: "Ajuan",
};

function formatDateTime(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MonitoringClient({ role }: { role: "admin" | "wd2" }) {
  const canEdit = role === "admin";
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [attention, setAttention] = useState<AttentionItem[]>([]);
  const [entityType, setEntityType] = useState<string>("");

  const loadAttention = useCallback(async () => {
    const res = await fetch("/api/inventory/summary", { cache: "no-store" });
    const data = await res.json();
    setAttention(data.needs_attention ?? []);
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (entityType) params.set("entityType", entityType);
    const res = await fetch(`/api/monitor/logs?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();
    setLogs(data.items ?? []);
    setLoading(false);
  }, [entityType]);

  useEffect(() => {
    loadAttention();
  }, [loadAttention]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, ActivityLog[]>();
    for (const log of logs) {
      const key = log.createdAt
        ? new Date(log.createdAt).toLocaleDateString("id-ID", {
            day: "2-digit",
            month: "long",
            year: "numeric",
          })
        : "-";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(log);
    }
    return Array.from(groups.entries());
  }, [logs]);

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-base font-medium">
          Perlu Perhatian
          {attention.length > 0 && (
            <span className="ml-2 text-xs px-2 py-1 rounded-full bg-red-500/15 text-red-600 dark:text-red-400">
              {attention.length} barang
            </span>
          )}
        </h2>

        {attention.length === 0 ? (
          <div className="text-sm text-muted-foreground">
            Semua barang dalam kondisi baik. Tidak ada yang perlu perhatian saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {attention.map((it) => (
              <div key={it.id} className="rounded-lg border bg-card p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">{it.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {it.itemCode} · {it.division}
                    </div>
                  </div>
                  <span
                    className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${
                      conditionColor[it.condition] || "bg-muted text-muted-foreground"
                    }`}
                  >
                    {it.condition}
                  </span>
                </div>
                {it.conditionNote && (
                  <div className="text-sm text-muted-foreground">{it.conditionNote}</div>
                )}
                {canEdit && (
                  <Link
                    href={`/maintenance?itemId=${it.id}`}
                    className="inline-flex items-center gap-1.5 h-8 rounded-md px-3 text-sm border bg-background hover:bg-accent"
                  >
                    <Wrench size={14} /> Buat Tiket
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-base font-medium flex items-center gap-2">
            <ClipboardList size={18} /> Log Aktivitas
          </h2>
          <div className="w-48">
            <Select
              value={entityType || "ALL"}
              onValueChange={(v) => setEntityType(v === "ALL" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Semua kegiatan" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Kegiatan</SelectItem>
                <SelectItem value="INVENTORY">Inventaris</SelectItem>
                <SelectItem value="TICKET">Maintenance</SelectItem>
                <SelectItem value="PROPOSAL">Ajuan</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Riwayat kegiatan dicatat otomatis oleh sistem setiap ada perubahan pada inventaris,
          maintenance/upgrade, atau ajuan — tidak ada input manual.
        </p>

        {loading ? (
          <div>Memuat…</div>
        ) : logs.length === 0 ? (
          <div className="text-sm text-muted-foreground">Belum ada kegiatan tercatat.</div>
        ) : (
          <div className="space-y-6">
            {groupedByDate.map(([date, entries]) => (
              <div key={date} className="space-y-3">
                <div className="text-xs font-medium text-muted-foreground">{date}</div>
                <div className="rounded-lg border bg-card divide-y">
                  {entries.map((log) => {
                    const Icon = entityIcon[log.entityType];
                    return (
                      <div key={log.id} className="flex gap-3 p-3">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                          <Icon size={15} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-sm">{log.message}</p>
                          <div className="text-xs text-muted-foreground">
                            {entityLabel[log.entityType]}
                            {role === "wd2" && ` · ${log.division}`}
                            {log.actorName && ` · ${log.actorName}`}
                            {" · "}
                            {formatDateTime(log.createdAt)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
