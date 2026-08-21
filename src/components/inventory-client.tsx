"use client";

import { useEffect, useMemo, useState, useCallback, FormEvent } from "react";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Plus, Tag, ImageOff, Star, X } from "lucide-react";
import Link from "next/link";
import { resizeImageFile } from "@/lib/image";
import { useToast } from "@/components/toast-provider";

type InventoryPhoto = { id: number; path: string };

type InventoryItem = {
  id: number;
  itemCode: string;
  name: string;
  division: string;
  location: string;
  condition: string;
  conditionNote?: string | null;
  quantity: number;
  unitPrice: number;
  acquiredAt?: string | null;
  imagePath?: string | null;
  photos?: InventoryPhoto[];
  isPublic?: boolean;
  updatedAt?: string | null;
};

const nf = new Intl.NumberFormat("id-ID");

export function InventoryClient({
  role,
  division: userDivision,
}: {
  role: "admin" | "wd2";
  division: string | null;
}) {
  const canEdit = role === "admin";
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [q, setQ] = useState("");
  const [division, setDivision] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");

  const headers = [
    "Foto",
    "Kode",
    "Nama",
    "Divisi",
    "Lokasi",
    "Kondisi",
    "Qty",
    "Harga Satuan",
    "Nilai",
    ...(canEdit ? ["Aksi"] : []),
  ];

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    if (q) params.set("q", q);
    if (division) params.set("division", division.toLowerCase());
    const res = await fetch(`/api/inventory/items?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();
    setItems(data.items ?? []);
    setLoading(false);
  }, [page, q, division]);

  useEffect(() => {
    load();
  }, [load]);

  const onSearch = useCallback(async () => {
    setPage(1);
    await load();
  }, [load]);

  const onCreate = useCallback(
    async (form: FormData) => {
      const payload = {
        name: String(form.get("name") || "").trim(),
        division: String(form.get("division") || "").trim(),
        location: String(form.get("location") || "").trim(),
        condition: String(form.get("condition") || "Baik").trim(),
        conditionNote: String(form.get("conditionNote") || "").trim(),
        quantity: Number(form.get("quantity") || 0),
        unitPrice: Number(form.get("unitPrice") || 0),
        acquiredAt: String(form.get("acquiredAt") || "") || undefined,
        isPublic: form.get("isPublic") === "on",
      };
      const res = await fetch("/api/inventory/items", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const created = (await res.json()) as InventoryItem;
        (document.getElementById("create-form") as HTMLFormElement)?.reset();
        setShowCreate(false);
        await load();
        setPhotoError("");
        setEditing(created);
        toast.success(`Item "${created.name}" berhasil ditambahkan`);
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Gagal menambah item");
      }
    },
    [load, toast]
  );

  const onEdit = useCallback(async (it: InventoryItem) => {
    setPhotoError("");
    setEditing(it);
    const res = await fetch(`/api/inventory/items/${it.id}`, { cache: "no-store" });
    if (res.ok) setEditing(await res.json());
  }, []);

  const onDelete = useCallback(
    async (id: number) => {
      setDeleteError("");
      if (confirmingDelete !== id) {
        setConfirmingDelete(id);
        return;
      }
      setConfirmingDelete(null);
      const res = await fetch(`/api/inventory/items/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setDeleteError(data.error || "Gagal menghapus item");
        toast.error(data.error || "Gagal menghapus item");
        return;
      }
      await load();
      toast.success("Item berhasil dihapus");
    },
    [load, confirmingDelete, toast]
  );

  const onUpdate = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!editing) return;
      const fd = new FormData(e.currentTarget);
      const payload = {
        // itemCode sengaja tidak dikirim (immutable)
        name: String(fd.get("name") || "").trim(),
        division: String(fd.get("division") || "").trim(),
        location: String(fd.get("location") || "").trim(),
        condition: String(fd.get("condition") || "").trim() || undefined,
        conditionNote: String(fd.get("conditionNote") || "").trim(),
        quantity: Number(fd.get("quantity") || 0),
        unitPrice: Number(fd.get("unitPrice") || 0),
        acquiredAt: String(fd.get("acquiredAt") || "") || undefined,
        isPublic: fd.get("isPublic") === "on",
      };
      const res = await fetch(`/api/inventory/items/${editing.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Gagal memperbarui item");
        return;
      }
      setEditing(null);
      await load();
      toast.success("Perubahan berhasil disimpan");
    },
    [editing, load, toast]
  );

  const uploadPhotos = useCallback(
    async (files: File[]) => {
      if (!editing || files.length === 0) return;
      setPhotoError("");
      setUploadingPhoto(true);
      const fd = new FormData();
      for (const file of files) {
        const resized = await resizeImageFile(file);
        fd.append("photos", resized);
      }
      const res = await fetch(`/api/inventory/items/${editing.id}/photos`, {
        method: "POST",
        body: fd,
      });
      setUploadingPhoto(false);
      if (res.ok) {
        const updated = (await res.json()) as InventoryItem;
        setEditing(updated);
        await load();
        toast.success(
          files.length > 1 ? `${files.length} foto berhasil diupload` : "Foto berhasil diupload"
        );
      } else {
        const data = await res.json().catch(() => ({}));
        const message = data.error || "Gagal mengupload foto";
        setPhotoError(message);
        toast.error(message);
      }
    },
    [editing, load, toast]
  );

  const removePhoto = useCallback(
    async (photoId: number) => {
      if (!editing) return;
      setPhotoError("");
      setUploadingPhoto(true);
      const res = await fetch(`/api/inventory/items/${editing.id}/photos/${photoId}`, {
        method: "DELETE",
      });
      setUploadingPhoto(false);
      if (res.ok) {
        const updated = (await res.json()) as InventoryItem;
        setEditing(updated);
        await load();
        toast.success("Foto berhasil dihapus");
      } else {
        setPhotoError("Gagal menghapus foto");
        toast.error("Gagal menghapus foto");
      }
    },
    [editing, load, toast]
  );

  const setCoverPhoto = useCallback(
    async (photoId: number) => {
      if (!editing) return;
      setPhotoError("");
      setUploadingPhoto(true);
      const res = await fetch(`/api/inventory/items/${editing.id}/photos/${photoId}/cover`, {
        method: "PATCH",
      });
      setUploadingPhoto(false);
      if (res.ok) {
        const updated = (await res.json()) as InventoryItem;
        setEditing(updated);
        await load();
        toast.success("Foto sampul diperbarui");
      } else {
        setPhotoError("Gagal mengatur foto sampul");
        toast.error("Gagal mengatur foto sampul");
      }
    },
    [editing, load, toast]
  );

  const rows = useMemo(() => {
    return items.map((it) => [
      it.imagePath ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`thumb-${it.id}`}
          src={it.imagePath}
          alt={it.name}
          className="h-10 w-10 rounded object-cover border"
        />
      ) : (
        <div
          key={`thumb-${it.id}`}
          className="h-10 w-10 rounded border bg-muted flex items-center justify-center text-muted-foreground"
        >
          <ImageOff size={16} />
        </div>
      ),
      it.itemCode,
      it.name,
      it.division,
      it.location,
      it.condition,
      nf.format(it.quantity ?? 0),
      nf.format(it.unitPrice ?? 0),
      nf.format((it.quantity ?? 0) * (it.unitPrice ?? 0)),
      ...(canEdit
        ? [
            <div key={it.id} className="flex gap-2">
              <Link
                href={`/items/${it.id}/label/print`}
                target="_blank"
                className="inline-flex items-center gap-1 h-8 rounded-md px-3 text-sm border bg-background hover:bg-accent"
              >
                <Tag size={14} /> Label
              </Link>
              <Button size="sm" variant="secondary" onClick={() => onEdit(it)}>
                Edit
              </Button>
              <Button size="sm" variant="destructive" onClick={() => onDelete(it.id)}>
                {confirmingDelete === it.id ? "Yakin?" : "Hapus"}
              </Button>
              {confirmingDelete === it.id && (
                <Button size="sm" variant="secondary" onClick={() => setConfirmingDelete(null)}>
                  Batal
                </Button>
              )}
            </div>,
          ]
        : []),
    ]);
  }, [items, onEdit, onDelete, canEdit, confirmingDelete]);

  return (
    <div className="space-y-6">
      <div className="flex items-end gap-3 flex-wrap">
        <div className="space-y-1">
          <label className="text-sm text-muted-foreground">Cari</label>
          <div className="flex gap-2">
            <Input
              placeholder="Nama / Kode"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {!canEdit && (
              <Input
                placeholder="Divisi"
                value={division}
                onChange={(e) => setDivision(e.target.value)}
              />
            )}
            <Button onClick={onSearch}>Filter</Button>
          </div>
        </div>
        <div className="ml-auto" />
        {canEdit && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus size={16} /> Tambah Item
          </Button>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-medium">Daftar Inventaris</h2>
        {deleteError && <p className="text-sm text-destructive">{deleteError}</p>}
        {loading ? (
          <div>Memuat…</div>
        ) : (
          <DataTable headers={headers} rows={rows} limit={pageSize} />
        )}
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Prev
          </Button>
          <Button onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </section>
      {canEdit && (
        <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Tambah Item">
          <form
            id="create-form"
            className="grid grid-cols-1 md:grid-cols-2 gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              onCreate(new FormData(e.currentTarget));
            }}
          >
            <Input name="name" placeholder="Nama *" required />
            <div className="md:col-span-2 text-xs text-muted-foreground -mt-1">
              Kode inventaris dibuat otomatis (format: INV/{"{Divisi}"}/{"{Tahun}"}/{"{Urut}"})
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Divisi</label>
              <input type="hidden" name="division" value={userDivision ?? ""} />
              <div className="h-9 flex items-center rounded-md border bg-muted px-3 text-sm text-muted-foreground">
                {userDivision}
              </div>
            </div>
            <Input name="location" placeholder="Lokasi" />
            <Input name="condition" placeholder="Kondisi (Baik/Rusak)" />
            <Input name="quantity" type="number" placeholder="Qty" />
            <Input name="unitPrice" type="number" placeholder="Harga Satuan" />
            <Input name="acquiredAt" type="date" placeholder="Tanggal Akuisisi" />
            <div className="md:col-span-2">
              <label className="text-xs text-muted-foreground">
                Keterangan Kondisi (tampil di katalog publik)
              </label>
              <textarea
                name="conditionNote"
                rows={2}
                placeholder="mis. Layar retak di pojok kanan atas, masih bisa dipakai normal"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
              />
            </div>
            <label className="md:col-span-2 flex items-center gap-2 text-sm">
              <input type="checkbox" name="isPublic" defaultChecked className="size-4" />
              Tampilkan di katalog publik (bisa dilihat umum via QR code)
            </label>
            <p className="md:col-span-2 text-xs text-muted-foreground">
              Setelah disimpan, form akan terbuka lagi untuk menambahkan foto.
            </p>
            <div className="md:col-span-2 flex justify-end gap-2 mt-2">
              <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan</Button>
            </div>
          </form>
        </Modal>
      )}

      {canEdit && editing && (
        <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Item">
          <div className="mb-4 pb-4 border-b space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                Galeri Foto {editing.photos?.length ? `(${editing.photos.length})` : ""}
              </span>
              <label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  disabled={uploadingPhoto}
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    if (files.length) uploadPhotos(files);
                    e.target.value = "";
                  }}
                />
                <span className="inline-flex items-center h-8 rounded-md px-3 text-sm border bg-background hover:bg-accent cursor-pointer">
                  {uploadingPhoto ? "Mengupload…" : "+ Tambah Foto"}
                </span>
              </label>
            </div>
            {photoError && <p className="text-xs text-destructive">{photoError}</p>}
            {editing.photos && editing.photos.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {editing.photos.map((photo) => {
                  const isCover = editing.imagePath === photo.path;
                  return (
                    <div
                      key={photo.id}
                      className="relative aspect-square rounded-md overflow-hidden border group"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.path}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                      {isCover && (
                        <span className="absolute bottom-1 left-1 inline-flex items-center gap-1 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-medium">
                          <Star size={10} className="fill-current" /> Sampul
                        </span>
                      )}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-start justify-end gap-1 p-1 opacity-0 group-hover:opacity-100">
                        {!isCover && (
                          <button
                            type="button"
                            title="Jadikan sampul"
                            disabled={uploadingPhoto}
                            onClick={() => setCoverPhoto(photo.id)}
                            className="size-6 flex items-center justify-center rounded bg-background/90 hover:bg-background"
                          >
                            <Star size={12} />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Hapus foto"
                          disabled={uploadingPhoto}
                          onClick={() => removePhoto(photo.id)}
                          className="size-6 flex items-center justify-center rounded bg-background/90 hover:bg-destructive hover:text-destructive-foreground"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-20 w-20 rounded border bg-muted flex items-center justify-center text-muted-foreground">
                <ImageOff size={24} />
              </div>
            )}
          </div>
          <form
            className="grid grid-cols-1 md:grid-cols-4 gap-3"
            onSubmit={onUpdate}
          >
            <div className="md:col-span-2">
              <label className="text-xs text-muted-foreground">
                Kode (tidak dapat diubah)
              </label>
              <Input
                name="itemCode"
                defaultValue={editing.itemCode}
                disabled
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-muted-foreground">Nama</label>
              <Input name="name" defaultValue={editing.name} required />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                Divisi (tidak dapat diubah)
              </label>
              <input type="hidden" name="division" value={editing.division} />
              <div className="h-9 flex items-center rounded-md border bg-muted px-3 text-sm text-muted-foreground">
                {editing.division}
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Lokasi</label>
              <Input name="location" defaultValue={editing.location} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Kondisi</label>
              <Input name="condition" defaultValue={editing.condition} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Qty</label>
              <Input
                name="quantity"
                type="number"
                defaultValue={editing.quantity}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                Harga Satuan
              </label>
              <Input
                name="unitPrice"
                type="number"
                defaultValue={editing.unitPrice}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                Tanggal Akuisisi
              </label>
              <Input
                name="acquiredAt"
                type="date"
                defaultValue={editing.acquiredAt || ""}
              />
            </div>
            <div className="md:col-span-4">
              <label className="text-xs text-muted-foreground">
                Keterangan Kondisi (tampil di katalog publik)
              </label>
              <textarea
                name="conditionNote"
                rows={2}
                defaultValue={editing.conditionNote || ""}
                placeholder="mis. Layar retak di pojok kanan atas, masih bisa dipakai normal"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
              />
            </div>
            <label className="md:col-span-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="isPublic"
                defaultChecked={editing.isPublic ?? true}
                className="size-4"
              />
              Tampilkan di katalog publik (bisa dilihat umum via QR code)
            </label>
            <div className="md:col-span-4 flex justify-end gap-2 mt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditing(null)}
              >
                Batal
              </Button>
              <Button type="submit">Simpan Perubahan</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
