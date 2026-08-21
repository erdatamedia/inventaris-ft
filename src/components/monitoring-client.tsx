"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Plus, Wrench } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/toast-provider";

type Log = {
  id: number;
  itemId: number;
  status: "UP" | "DOWN" | "WARN";
  metric?: string;
  note?: string;
  createdAt?: string;
};

type InventoryOption = {
  id: number;
  itemCode: string;
  name: string;
};

const statusStyle: Record<Log["status"], string> = {
  UP: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  DOWN: "bg-red-500/15 text-red-600 dark:text-red-400",
  WARN: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
};

export function MonitoringClient({ role }: { role: "admin" | "wd2" }) {
  const canEdit = role === "admin";
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<Log[]>([]);
  const [latestByItem, setLatestByItem] = useState<Log[]>([]);
  const [inventoryOptions, setInventoryOptions] = useState<InventoryOption[]>([]);
  const [itemId, setItemId] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [showCreate, setShowCreate] = useState(false);

  const headers = ["ID", "Barang", "Status", "Metric", "Catatan", "Waktu"];

  const itemLabel = useCallback(
    (id: number) => {
      const found = inventoryOptions.find((o) => o.id === id);
      return found ? `${found.itemCode} — ${found.name}` : `#${id}`;
    },
    [inventoryOptions]
  );

  useEffect(() => {
    fetch("/api/inventory/items?page=1&pageSize=200", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        setInventoryOptions(
          (data.items ?? []).map((it: InventoryOption) => ({
            id: it.id,
            itemCode: it.itemCode,
            name: it.name,
          }))
        );
      });
  }, []);

  const loadOverview = useCallback(async () => {
    const res = await fetch(`/api/monitor/logs`, { cache: "no-store" });
    const data = await res.json();
    const all = (data.items ?? []) as Log[];
    const seen = new Set<number>();
    const latest: Log[] = [];
    for (const l of all) {
      if (!seen.has(l.itemId)) {
        seen.add(l.itemId);
        latest.push(l);
      }
    }
    setLatestByItem(latest);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (itemId) params.set("itemId", itemId);
    if (status) params.set("status", status);
    const res = await fetch(`/api/monitor/logs?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();
    setLogs(data.items ?? []);
    setLoading(false);
  }, [itemId, status]);

  useEffect(() => {
    load();
    loadOverview();
  }, [load, loadOverview]);

  const rows = useMemo(
    () =>
      logs.map((l) => [
        l.id,
        itemLabel(l.itemId),
        <span key={l.id} className={`text-xs px-2 py-1 rounded-full ${statusStyle[l.status]}`}>
          {l.status}
        </span>,
        l.metric || "",
        l.note || "",
        l.createdAt ? new Date(l.createdAt).toLocaleString("id-ID") : "",
      ]),
    [logs, itemLabel]
  );

  async function onCreate(form: FormData) {
    const payload = {
      itemId: Number(form.get("itemId") || 0),
      status: String(form.get("status") || "UP") as Log["status"],
      metric: String(form.get("metric") || ""),
      note: String(form.get("note") || ""),
    };
    const res = await fetch("/api/monitor/logs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      (document.getElementById("log-form") as HTMLFormElement)?.reset();
      setShowCreate(false);
      await load();
      await loadOverview();
      toast.success("Log monitoring berhasil ditambahkan");
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Gagal menambah log");
    }
  }

  const problemCount = latestByItem.filter((l) => l.status !== "UP").length;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-medium">
            Status Barang Terkini
            {problemCount > 0 && (
              <span className="ml-2 text-xs px-2 py-1 rounded-full bg-red-500/15 text-red-600 dark:text-red-400">
                {problemCount} perlu perhatian
              </span>
            )}
          </h2>
          {canEdit && (
            <Button onClick={() => setShowCreate(true)}>
              <Plus size={16} /> Tambah Log
            </Button>
          )}
        </div>

        {latestByItem.length === 0 ? (
          <div className="text-sm text-muted-foreground">Belum ada log monitoring.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {latestByItem.map((l) => (
              <div key={l.itemId} className="rounded-lg border bg-card p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium">{itemLabel(l.itemId)}</div>
                  <span className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${statusStyle[l.status]}`}>
                    {l.status}
                  </span>
                </div>
                {l.note && <div className="text-sm text-muted-foreground">{l.note}</div>}
                <div className="text-xs text-muted-foreground">
                  {l.createdAt ? new Date(l.createdAt).toLocaleString("id-ID") : ""}
                </div>
                {canEdit && l.status !== "UP" && (
                  <Link
                    href={`/maintenance?itemId=${l.itemId}`}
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
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-sm text-muted-foreground">Barang</label>
            <Select value={itemId || "ALL"} onValueChange={(v) => setItemId(v === "ALL" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Semua" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua</SelectItem>
                {inventoryOptions.map((o) => (
                  <SelectItem key={o.id} value={String(o.id)}>
                    {o.itemCode} — {o.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm text-muted-foreground">Status</label>
            <Select value={status || "ALL"} onValueChange={(v) => setStatus(v === "ALL" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Semua" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua</SelectItem>
                <SelectItem value="UP">UP</SelectItem>
                <SelectItem value="DOWN">DOWN</SelectItem>
                <SelectItem value="WARN">WARN</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Button onClick={load}>Filter</Button>
          </div>
        </div>

        <h2 className="text-base font-medium">Riwayat Log</h2>
        {loading ? (
          <div>Memuat…</div>
        ) : (
          <DataTable headers={headers} rows={rows} limit={20} />
        )}
      </section>

      {canEdit && (
        <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Tambah Log">
          <form
            id="log-form"
            className="grid grid-cols-1 md:grid-cols-2 gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              onCreate(new FormData(e.currentTarget));
            }}
          >
            <select
              name="itemId"
              required
              defaultValue=""
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="" disabled>
                Pilih Barang *
              </option>
              {inventoryOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.itemCode} — {o.name}
                </option>
              ))}
            </select>
            <select
              name="status"
              defaultValue="UP"
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="UP">UP</option>
              <option value="DOWN">DOWN</option>
              <option value="WARN">WARN</option>
            </select>
            <Input name="metric" placeholder='Metric (mis. {"cpu":20})' className="md:col-span-2" />
            <Input name="note" placeholder="Catatan" className="md:col-span-2" />
            <div className="md:col-span-2 flex justify-end gap-2 mt-2">
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
