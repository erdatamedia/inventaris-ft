import { KpiCard } from "@/components/kpi-card";
import { DataTable } from "@/components/data-table";
import type { ReactNode } from "react";
import { LastUpdate } from "@/components/last-update";
import { headers as nextHeaders, cookies } from "next/headers";
import { Boxes, Building2, Wallet, Clock } from "lucide-react";

const nf = new Intl.NumberFormat("id-ID");

export const revalidate = 60; // revalidate data every 60s

async function getBaseUrl() {
  // Prefer explicit base URL if provided
  if (process.env.NEXT_PUBLIC_BASE_URL) return process.env.NEXT_PUBLIC_BASE_URL;
  const h = await nextHeaders();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || "http";
  return `${proto}://${host}`;
}

export default async function DashboardPage() {
  const base = await getBaseUrl();
  const jar = await cookies();
  const cookieHeader = jar.toString();

  // --- Fetch summary dari Hono (DB) ---
  const summaryRes = await fetch(`${base}/api/inventory/summary`, {
    cache: "no-store",
    headers: { cookie: cookieHeader },
  });

  // --- Fetch list (tabel) dari Hono (DB) ---
  const listRes = await fetch(
    `${base}/api/inventory/items?page=1&pageSize=10`,
    {
      cache: "no-store",
      headers: { cookie: cookieHeader },
    }
  );

  if (!summaryRes.ok || !listRes.ok) {
    const msg = `Gagal memuat data dari backend Hono: summary=${summaryRes.status}, list=${listRes.status}`;
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <div className="text-sm text-red-500">{msg}</div>
      </div>
    );
  }

  const summary = await summaryRes.json();
  const list = await listRes.json();

  // Bentuk tabel dari skema DB inventaris
  const headers: string[] = [
    "Kode",
    "Nama",
    "Divisi",
    "Lokasi",
    "Kondisi",
    "Qty",
    "Harga Satuan",
    "Nilai",
  ];

  type InventoryItem = {
    itemCode: string;
    name: string;
    division: string;
    location: string;
    condition: string;
    quantity: number;
    unitPrice: number;
  };

  const dataRows: ReactNode[][] = ((list.items ?? []) as InventoryItem[]).map(
    (it) => [
      it.itemCode,
      it.name,
      it.division,
      it.location,
      it.condition,
      nf.format(it.quantity ?? 0),
      nf.format(it.unitPrice ?? 0),
      nf.format((it.quantity ?? 0) * (it.unitPrice ?? 0)),
    ]
  );

  const totalItems: number =
    typeof summary?.total_items === "number"
      ? summary.total_items
      : dataRows.length;
  const totalDivisi: number = Array.isArray(summary?.by_division)
    ? summary.by_division.length
    : 0;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Overview</h1>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Item" value={nf.format(totalItems)} icon={Boxes} />
        <KpiCard title="Total Divisi" value={String(totalDivisi)} icon={Building2} />
        <KpiCard
          title="Nilai Aset"
          value={`Rp ${nf.format(summary?.grand_total ?? 0)}`}
          icon={Wallet}
        />
        <KpiCard title="Last Update" value={<LastUpdate />} icon={Clock} />
      </div>

      {/* Tabel ringkas 10 baris */}
      <section className="space-y-3">
        <h2 className="text-base font-medium">Data Terbaru</h2>
        <DataTable headers={headers} rows={dataRows} limit={10} />
      </section>
    </div>
  );
}
