"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ImageOff } from "lucide-react";

type PublicItem = {
  itemCode: string;
  name: string;
  division: string;
  location: string;
  condition: string;
  imagePath?: string | null;
};

const conditionColor: Record<string, string> = {
  Baik: "bg-emerald-500/15 text-emerald-600",
  Rusak: "bg-red-500/15 text-red-600",
  "Perlu Upgrade": "bg-amber-500/15 text-amber-600",
};

export function PublicCatalogClient() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<PublicItem[]>([]);
  const [q, setQ] = useState("");
  const [division, setDivision] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (division) params.set("division", division);
    const res = await fetch(`/api/public/catalog?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();
    setItems(data.items ?? []);
    setLoading(false);
  }, [q, division]);

  useEffect(() => {
    load();
  }, [load]);

  const divisions = Array.from(new Set(items.map((i) => i.division))).sort();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          placeholder="Cari nama atau kode barang…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          value={division}
          onChange={(e) => setDivision(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm sm:w-56"
        >
          <option value="">Semua Divisi</option>
          {divisions.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <Button onClick={load}>Cari</Button>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Memuat…</div>
      ) : items.length === 0 ? (
        <div className="text-sm text-muted-foreground">Tidak ada barang ditemukan.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((it) => (
            <Link
              key={it.itemCode}
              href={`/katalog/${encodeURIComponent(it.itemCode)}`}
              className="rounded-lg border bg-card overflow-hidden hover:border-foreground/20 transition-colors"
            >
              {it.imagePath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.imagePath} alt={it.name} className="w-full h-36 object-cover" />
              ) : (
                <div className="w-full h-36 bg-muted flex items-center justify-center text-muted-foreground">
                  <ImageOff size={28} />
                </div>
              )}
              <div className="p-4 space-y-2">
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
                <div className="text-sm text-muted-foreground">
                  {it.division} · {it.location || "-"}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
