import { redirect, notFound } from "next/navigation";
import { headers as nextHeaders, cookies } from "next/headers";
import QRCode from "qrcode";
import { getCurrentUser } from "@/lib/auth-server";
import { PrintButton } from "@/components/print-button";

type InventoryItem = {
  id: number;
  itemCode: string;
  name: string;
  division: string;
  location: string;
  condition: string;
};

async function getBaseUrl() {
  if (process.env.NEXT_PUBLIC_BASE_URL) return process.env.NEXT_PUBLIC_BASE_URL;
  const h = await nextHeaders();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || "http";
  return `${proto}://${host}`;
}

export default async function LabelPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const base = await getBaseUrl();
  const jar = await cookies();
  const res = await fetch(`${base}/api/inventory/items/${id}`, {
    cache: "no-store",
    headers: { cookie: jar.toString() },
  });
  if (res.status === 404) notFound();
  if (!res.ok) {
    return <div className="p-8 text-red-500">Gagal memuat data barang.</div>;
  }
  const item = (await res.json()) as InventoryItem;

  const publicUrl = `${base}/katalog/${encodeURIComponent(item.itemCode)}`;
  const qrDataUrl = await QRCode.toDataURL(publicUrl, { margin: 1, width: 240 });

  return (
    <div className="min-h-dvh bg-muted print:bg-white">
      <div className="max-w-md mx-auto py-8 px-4 print:py-0 print:px-0">
        <div className="flex justify-end mb-4 print:hidden">
          <PrintButton />
        </div>

        <div className="bg-white text-black rounded-lg shadow-sm border p-6 print:border-0 print:shadow-none print:rounded-none">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrDataUrl} alt={`QR ${item.itemCode}`} width={140} height={140} />
            <div className="min-w-0">
              <div className="text-xs uppercase text-neutral-500">Fakultas Teknik</div>
              <div className="font-semibold truncate">{item.name}</div>
              <div className="text-sm text-neutral-600">{item.itemCode}</div>
              <div className="text-sm text-neutral-600">{item.division}</div>
              {item.location && <div className="text-xs text-neutral-500">{item.location}</div>}
            </div>
          </div>
          <div className="text-xs text-neutral-500 mt-4 pt-3 border-t">
            Scan QR untuk melihat informasi barang ini di{" "}
            <span className="font-medium">{publicUrl}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
