import { redirect, notFound } from "next/navigation";
import { headers as nextHeaders, cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth-server";
import { PrintButton } from "@/components/print-button";

const nf = new Intl.NumberFormat("id-ID");

type TicketItem = {
  id: number;
  type: "MAINTENANCE" | "UPGRADE";
  title: string;
  description?: string;
  cost: number;
};

type ProposalDetail = {
  id: number;
  number: string;
  title: string;
  division: string;
  note?: string;
  status: string;
  totalCost: number;
  createdByName: string;
  createdAt?: string;
  submittedAt?: string | null;
  decidedByName?: string;
  decisionNote?: string | null;
  decidedAt?: string | null;
  items: TicketItem[];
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

export default async function PrintProposalPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const base = await getBaseUrl();
  const jar = await cookies();
  const res = await fetch(`${base}/api/proposals/${id}`, {
    cache: "no-store",
    headers: { cookie: jar.toString() },
  });
  if (res.status === 404) notFound();
  if (!res.ok) {
    return <div className="p-8 text-red-500">Gagal memuat surat ajuan.</div>;
  }
  const p = (await res.json()) as ProposalDetail;

  return (
    <div className="min-h-dvh bg-muted print:bg-white">
      <div className="max-w-3xl mx-auto py-8 px-4 print:py-0 print:px-0">
        <div className="flex justify-end mb-4 print:hidden">
          <PrintButton />
        </div>

        <div className="bg-white text-black rounded-lg shadow-sm border p-10 print:border-0 print:shadow-none print:rounded-none space-y-6 leading-relaxed">
          <header className="text-center space-y-1 border-b-2 border-black pb-4">
            <div className="text-lg font-bold uppercase">Fakultas Teknik</div>
            <div className="text-sm">Sistem Inventaris — Divisi {p.division}</div>
          </header>

          <div className="flex justify-between text-sm">
            <div className="space-y-0.5">
              <div>Nomor : {p.number}</div>
              <div>Lampiran : {p.items.length} item</div>
              <div>Perihal : Ajuan {p.title}</div>
            </div>
            <div>{formatDate(p.submittedAt || p.createdAt)}</div>
          </div>

          <div className="text-sm space-y-1">
            <div>Kepada Yth.</div>
            <div className="font-medium">Wakil Dekan 2 Fakultas Teknik</div>
            <div>di tempat</div>
          </div>

          <p className="text-sm">
            Dengan hormat, sehubungan dengan hasil monitoring inventaris pada Divisi{" "}
            <b>{p.division}</b>, bersama ini kami mengajukan permohonan{" "}
            <b>maintenance/upgrade</b> atas barang-barang berikut yang memerlukan tindak lanjut:
          </p>

          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-y border-black">
                <th className="text-left py-1.5 pr-2 w-8">No</th>
                <th className="text-left py-1.5 pr-2">Tipe</th>
                <th className="text-left py-1.5 pr-2">Uraian</th>
                <th className="text-right py-1.5">Estimasi Biaya</th>
              </tr>
            </thead>
            <tbody>
              {p.items.map((it, idx) => (
                <tr key={it.id} className="border-b border-black/20">
                  <td className="py-1.5 pr-2 align-top">{idx + 1}</td>
                  <td className="py-1.5 pr-2 align-top">{it.type}</td>
                  <td className="py-1.5 pr-2 align-top">
                    {it.title}
                    {it.description && (
                      <div className="text-xs text-neutral-600">{it.description}</div>
                    )}
                  </td>
                  <td className="py-1.5 text-right align-top">Rp {nf.format(it.cost || 0)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="py-2 text-right font-medium">
                  Total
                </td>
                <td className="py-2 text-right font-medium border-t border-black">
                  Rp {nf.format(p.totalCost)}
                </td>
              </tr>
            </tfoot>
          </table>

          {p.note && (
            <p className="text-sm">
              <b>Catatan / Alasan Pengajuan:</b> {p.note}
            </p>
          )}

          <p className="text-sm">
            Demikian surat ajuan ini kami sampaikan. Atas perhatian dan persetujuan Bapak/Ibu,
            kami ucapkan terima kasih.
          </p>

          <div className="grid grid-cols-2 gap-6 pt-8 text-sm">
            <div className="space-y-16">
              <div>Mengetahui,</div>
              <div>
                <div className="font-medium">Wakil Dekan 2 Fakultas Teknik</div>
                {p.status === "APPROVED" || p.status === "REJECTED" ? (
                  <>
                    <div className="mt-1">
                      Status:{" "}
                      <b>{p.status === "APPROVED" ? "DISETUJUI" : "DITOLAK"}</b> (
                      {formatDate(p.decidedAt)})
                    </div>
                    {p.decisionNote && <div className="text-xs">Catatan: {p.decisionNote}</div>}
                    <div className="text-xs mt-1">({p.decidedByName})</div>
                  </>
                ) : (
                  <div className="text-xs mt-1">(_________________________)</div>
                )}
              </div>
            </div>
            <div className="space-y-16 text-right">
              <div>Hormat kami,</div>
              <div>
                <div className="font-medium">Pengaju</div>
                <div className="text-xs mt-1">({p.createdByName})</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
