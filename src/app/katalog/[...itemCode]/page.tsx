import Link from "next/link";
import { notFound } from "next/navigation";
import { headers as nextHeaders } from "next/headers";
import { ArrowLeft, Wrench, ArrowUpCircle } from "lucide-react";
import { PageTransition } from "@/components/page-transition";

type HistoryEntry = {
  id: number;
  type: "MAINTENANCE" | "UPGRADE";
  title: string;
  description?: string | null;
  status: "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELED";
  createdAt?: string | null;
  updatedAt?: string | null;
};

type PublicItem = {
  itemCode: string;
  name: string;
  division: string;
  location: string;
  condition: string;
  conditionNote?: string | null;
  acquiredAt?: string | null;
  imagePath?: string | null;
  history: HistoryEntry[];
};

const conditionColor: Record<string, string> = {
  Baik: "bg-emerald-500/15 text-emerald-600",
  Rusak: "bg-red-500/15 text-red-600",
  "Perlu Upgrade": "bg-amber-500/15 text-amber-600",
};

const statusLabel: Record<HistoryEntry["status"], string> = {
  OPEN: "Menunggu",
  IN_PROGRESS: "Dikerjakan",
  DONE: "Selesai",
  CANCELED: "Dibatalkan",
};

const statusColor: Record<HistoryEntry["status"], string> = {
  OPEN: "bg-amber-500/15 text-amber-600",
  IN_PROGRESS: "bg-blue-500/15 text-blue-600",
  DONE: "bg-emerald-500/15 text-emerald-600",
  CANCELED: "bg-muted text-muted-foreground",
};

async function getBaseUrl() {
  if (process.env.NEXT_PUBLIC_BASE_URL) return process.env.NEXT_PUBLIC_BASE_URL;
  const h = await nextHeaders();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || "http";
  return `${proto}://${host}`;
}

function formatDate(iso?: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export default async function PublicItemDetailPage({
  params,
}: {
  params: Promise<{ itemCode: string[] }>;
}) {
  const { itemCode: itemCodeSegments } = await params;
  // Kode inventaris (mis. INV/IT/2026/001) mengandung "/", jadi route ini pakai catch-all
  // segment dan disatukan lagi di sini — bukan [itemCode] tunggal, karena Next.js menolak
  // "%2F" di dalam satu dynamic segment. decodeURIComponent per-segmen juga menangani link
  // lama yang masih mengirim seluruh kode sebagai satu segmen dengan "/" ter-encode (%2F).
  const itemCode = itemCodeSegments.map((s) => decodeURIComponent(s)).join("/");
  const base = await getBaseUrl();
  const res = await fetch(`${base}/api/public/catalog/${encodeURIComponent(itemCode)}`, {
    cache: "no-store",
  });
  if (res.status === 404) notFound();
  if (!res.ok) {
    return <div className="p-8 text-red-500">Gagal memuat data barang.</div>;
  }
  const item = (await res.json()) as PublicItem;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b">
        <div className="max-w-2xl mx-auto px-4 py-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft size={14} /> Kembali ke Katalog
          </Link>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-8 space-y-6">
        <PageTransition>
        <div className="space-y-6">
        <div className="rounded-lg border bg-card overflow-hidden">
          {item.imagePath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.imagePath} alt={item.name} className="w-full h-64 object-cover" />
          ) : (
            <div className="w-full h-48 bg-muted flex items-center justify-center text-muted-foreground text-sm">
              Tidak ada foto
            </div>
          )}
          <div className="px-6 pb-6 pt-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-xl font-semibold">{item.name}</h1>
                <div className="text-sm text-muted-foreground">{item.itemCode}</div>
              </div>
              <span
                className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${
                  conditionColor[item.condition] || "bg-muted text-muted-foreground"
                }`}
              >
                {item.condition}
              </span>
            </div>

            {item.conditionNote && (
              <p className="text-sm text-muted-foreground bg-muted rounded-md px-3 py-2">
                {item.conditionNote}
              </p>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-2 border-t">
              <div>
                <dt className="text-muted-foreground">Divisi</dt>
                <dd className="font-medium">{item.division}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Lokasi</dt>
                <dd className="font-medium">{item.location || "-"}</dd>
              </div>
              {item.acquiredAt && (
                <div>
                  <dt className="text-muted-foreground">Tanggal Perolehan</dt>
                  <dd className="font-medium">{formatDate(item.acquiredAt)}</dd>
                </div>
              )}
            </dl>

            <p className="text-xs text-muted-foreground pt-2 border-t">
              Ini adalah aset inventaris Fakultas Teknik. Untuk informasi lebih lanjut atau
              pelaporan kerusakan, hubungi divisi terkait.
            </p>
          </div>
        </div>

        <div className="rounded-lg border bg-card px-6 py-5 space-y-4">
          <h2 className="text-sm font-medium">Riwayat Perawatan &amp; Upgrade</h2>
          {item.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada riwayat perawatan/upgrade untuk barang ini.</p>
          ) : (
            <ul className="space-y-4">
              {item.history.map((h) => {
                const Icon = h.type === "UPGRADE" ? ArrowUpCircle : Wrench;
                return (
                  <li key={h.id} className="flex gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <Icon size={15} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium">{h.title}</span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${statusColor[h.status]}`}
                        >
                          {statusLabel[h.status]}
                        </span>
                      </div>
                      {h.description && (
                        <p className="text-sm text-muted-foreground">{h.description}</p>
                      )}
                      <div className="text-xs text-muted-foreground">
                        {h.type === "UPGRADE" ? "Upgrade" : "Perawatan"} · {formatDate(h.createdAt)}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        </div>
        </PageTransition>
      </main>
    </div>
  );
}
