"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { Plus } from "lucide-react";
import { useToast } from "@/components/toast-provider";

type Ticket = {
  id: number;
  itemId: number;
  type: "MAINTENANCE" | "UPGRADE";
  title: string;
  description?: string;
  status: "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELED";
  cost: number;
  createdAt?: string;
  updatedAt?: string;
};

type InventoryOption = {
  id: number;
  itemCode: string;
  name: string;
};

const nf = new Intl.NumberFormat("id-ID");

const statusLabel: Record<Ticket["status"], string> = {
  OPEN: "Menunggu",
  IN_PROGRESS: "Dikerjakan",
  DONE: "Selesai",
  CANCELED: "Dibatalkan",
};

const statusColor: Record<Ticket["status"], string> = {
  OPEN: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  IN_PROGRESS: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  DONE: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  CANCELED: "bg-muted text-muted-foreground",
};

export function TicketsClient({ role }: { role: "admin" | "wd2" }) {
  const canEdit = role === "admin";
  const toast = useToast();
  const searchParams = useSearchParams();
  const presetItemId = searchParams.get("itemId") || "";
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Ticket[]>([]);
  const [inventoryOptions, setInventoryOptions] = useState<InventoryOption[]>([]);
  const [q, setQ] = useState("");
  const [type, setType] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    if (presetItemId && canEdit) setShowCreate(true);
  }, [presetItemId, canEdit]);

  const headers = [
    "ID",
    "Barang",
    "Tipe",
    "Judul",
    "Status",
    "Biaya",
    ...(canEdit ? ["Aksi"] : []),
  ];

  const itemLabel = useCallback(
    (itemId: number) => {
      const found = inventoryOptions.find((o) => o.id === itemId);
      return found ? `${found.itemCode} — ${found.name}` : `#${itemId}`;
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

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (type) params.set("type", type);
    if (status) params.set("status", status);
    const res = await fetch(`/api/tickets?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();
    setItems(data.items ?? []);
    setLoading(false);
  }, [q, type, status]);
  useEffect(() => {
    load();
  }, [load]);

  const changeStatus = useCallback(
    async (id: number, s: Ticket["status"]) => {
      const res = await fetch(`/api/tickets/${id}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: s }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Gagal memperbarui status tiket");
        return;
      }
      await load();
      toast.success(`Status tiket diubah ke ${statusLabel[s]}`);
    },
    [load, toast]
  );

  const rows = useMemo(
    () =>
      items.map((t) => [
        t.id,
        itemLabel(t.itemId),
        t.type,
        t.title,
        <span
          key={`status-${t.id}`}
          className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${statusColor[t.status]}`}
        >
          {statusLabel[t.status]}
        </span>,
        `Rp ${nf.format(t.cost || 0)}`,
        ...(canEdit
          ? [
              <div key={t.id} className="flex gap-2">
                {t.status === "OPEN" && (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => changeStatus(t.id, "IN_PROGRESS")}
                    >
                      Start
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => changeStatus(t.id, "CANCELED")}
                    >
                      Cancel
                    </Button>
                  </>
                )}
                {t.status === "IN_PROGRESS" && (
                  <>
                    <Button size="sm" onClick={() => changeStatus(t.id, "DONE")}>
                      Done
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => changeStatus(t.id, "CANCELED")}
                    >
                      Cancel
                    </Button>
                  </>
                )}
                {(t.status === "DONE" || t.status === "CANCELED") && (
                  <span className="text-xs text-muted-foreground">Tidak ada aksi</span>
                )}
              </div>,
            ]
          : []),
      ]),
    [items, changeStatus, canEdit, itemLabel]
  );

  async function onCreate(form: FormData) {
    const payload = {
      itemId: Number(form.get("itemId") || 0),
      type: String(form.get("type") || "MAINTENANCE") as Ticket["type"],
      title: String(form.get("title") || "").trim(),
      description: String(form.get("description") || ""),
      cost: Number(form.get("cost") || 0),
    };
    const res = await fetch("/api/tickets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      (document.getElementById("ticket-form") as HTMLFormElement)?.reset();
      setShowCreate(false);
      await load();
      toast.success("Tiket berhasil dibuat");
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Gagal membuat tiket");
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div className="md:col-span-2">
          <label className="text-sm text-muted-foreground">Cari</label>
          <Input
            placeholder="Judul / Deskripsi"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div>
          <label className="text-sm text-muted-foreground">Tipe</label>
          <Select
            value={type || "ALL"}
            onValueChange={(v) => setType(v === "ALL" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Semua" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua</SelectItem>
              <SelectItem value="MAINTENANCE">MAINTENANCE</SelectItem>
              <SelectItem value="UPGRADE">UPGRADE</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-sm text-muted-foreground">Status</label>
          <Select
            value={status || "ALL"}
            onValueChange={(v) => setStatus(v === "ALL" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Semua" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua</SelectItem>
              <SelectItem value="OPEN">OPEN</SelectItem>
              <SelectItem value="IN_PROGRESS">IN_PROGRESS</SelectItem>
              <SelectItem value="DONE">DONE</SelectItem>
              <SelectItem value="CANCELED">CANCELED</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="md:col-span-4 flex items-center justify-between gap-2">
          <Button onClick={load}>Filter</Button>
          {canEdit && (
            <Button onClick={() => setShowCreate(true)}>
              <Plus size={16} /> Buat Tiket
            </Button>
          )}
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-medium">Daftar Tiket</h2>
        {loading ? (
          <div>Memuat…</div>
        ) : (
          <DataTable headers={headers} rows={rows} limit={20} />
        )}
      </section>

      {canEdit && (
        <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Buat Tiket">
          <form
            id="ticket-form"
            className="grid grid-cols-1 md:grid-cols-2 gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              onCreate(new FormData(e.currentTarget));
            }}
          >
            <select
              name="itemId"
              required
              defaultValue={presetItemId}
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
              name="type"
              defaultValue="MAINTENANCE"
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="UPGRADE">UPGRADE</option>
            </select>
            <Input name="title" placeholder="Judul *" required className="md:col-span-2" />
            <Input name="description" placeholder="Deskripsi" className="md:col-span-2" />
            <Input name="cost" type="number" placeholder="Biaya" />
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
