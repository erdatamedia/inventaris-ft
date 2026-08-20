"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ImageOff } from "lucide-react";

type InventoryItem = {
  id: number;
  itemCode: string;
  name: string;
  division: string;
  location: string;
  condition: string;
  quantity: number;
  unitPrice: number;
  imagePath?: string | null;
};

const nf = new Intl.NumberFormat("id-ID");

const conditionColor: Record<string, string> = {
  Baik: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  Rusak: "bg-red-500/15 text-red-600 dark:text-red-400",
  "Perlu Upgrade": "bg-amber-500/15 text-amber-600 dark:text-amber-400",
};

export function CatalogClient() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: "1", pageSize: "200" });
    if (q) params.set("q", q);
    const res = await fetch(`/api/inventory/items?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();
    setItems(data.items ?? []);
    setLoading(false);
  }, [q]);

  useEffect(() => {
    load();
  }, [load]);

  const grouped = useMemo(() => {
    const map = new Map<string, InventoryItem[]>();
    for (const it of items) {
      const list = map.get(it.division) ?? [];
      list.push(it);
      map.set(it.division, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [items]);

  if (loading) return <div>Memuat…</div>;

  return (
    <div className="space-y-8">
      <div className="flex gap-2">
        <Input
          placeholder="Cari nama / kode barang…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Button onClick={load}>Cari</Button>
      </div>

      {grouped.length === 0 ? (
        <div className="text-sm text-muted-foreground">Tidak ada barang.</div>
      ) : (
        grouped.map(([division, list]) => (
          <section key={division} className="space-y-3">
            <h2 className="text-base font-medium">
              {division} <span className="text-muted-foreground font-normal">({list.length} barang)</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {list.map((it) => (
                <div key={it.id} className="rounded-lg border bg-card overflow-hidden space-y-2">
                  {it.imagePath ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={it.imagePath}
                      alt={it.name}
                      className="w-full h-36 object-cover"
                    />
                  ) : (
                    <div className="w-full h-36 bg-muted flex items-center justify-center text-muted-foreground">
                      <ImageOff size={28} />
                    </div>
                  )}
                  <div className="px-4 pb-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium">{it.name}</div>
                      <div className="text-xs text-muted-foreground">{it.itemCode}</div>
                    </div>
                    <span
                      className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${
                        conditionColor[it.condition] || "bg-muted text-muted-foreground"
                      }`}
                    >
                      {it.condition}
                    </span>
                  </div>
                  <div className="text-sm text-muted-foreground">{it.location || "-"}</div>
                  <div className="flex items-center justify-between text-sm pt-1 border-t">
                    <span>Qty: {nf.format(it.quantity)}</span>
                    <span className="font-medium">Rp {nf.format(it.unitPrice)}</span>
                  </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
