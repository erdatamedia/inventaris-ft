"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import Link from "next/link";
import { Printer, Plus } from "lucide-react";
import { useToast } from "@/components/toast-provider";

type Proposal = {
  id: number;
  number: string;
  title: string;
  division: string;
  note?: string;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
  totalCost: number;
  submittedAt?: string | null;
  decisionNote?: string | null;
  createdAt?: string;
};

type Ticket = {
  id: number;
  itemId: number;
  type: "MAINTENANCE" | "UPGRADE";
  title: string;
  status: "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELED";
  cost: number;
  proposalId: number | null;
};

const nf = new Intl.NumberFormat("id-ID");

const statusLabel: Record<Proposal["status"], string> = {
  DRAFT: "Draft",
  SUBMITTED: "Menunggu WD 2",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
};

const statusColor: Record<Proposal["status"], string> = {
  DRAFT: "bg-muted text-muted-foreground",
  SUBMITTED: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  APPROVED: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  REJECTED: "bg-red-500/15 text-red-600 dark:text-red-400",
};

export function ProposalsClient({ role }: { role: "admin" | "wd2" }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [openTickets, setOpenTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [deciding, setDeciding] = useState<{ id: number; decision: "APPROVED" | "REJECTED" } | null>(
    null
  );
  const [decisionNote, setDecisionNote] = useState("");
  const [decisionError, setDecisionError] = useState("");
  const [confirmingRemove, setConfirmingRemove] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [pRes, tRes] = await Promise.all([
      fetch("/api/proposals", { cache: "no-store" }),
      role === "admin"
        ? fetch("/api/tickets", { cache: "no-store" })
        : Promise.resolve(null),
    ]);
    const pData = await pRes.json();
    setProposals(pData.items ?? []);
    if (tRes) {
      const tData = await tRes.json();
      setOpenTickets(
        (tData.items ?? []).filter(
          (t: Ticket) => t.proposalId == null && t.status !== "CANCELED" && t.status !== "DONE"
        )
      );
    }
    setLoading(false);
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleTicket = (id: number) => {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const selectedCost = useMemo(
    () => openTickets.filter((t) => selected.includes(t.id)).reduce((sum, t) => sum + (t.cost || 0), 0),
    [openTickets, selected]
  );

  async function createProposal() {
    setError("");
    if (!title.trim() || selected.length === 0) {
      setError("Judul dan minimal 1 tiket wajib diisi");
      return;
    }
    const res = await fetch("/api/proposals", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, note, ticketIds: selected }),
    });
    if (res.ok) {
      setTitle("");
      setNote("");
      setSelected([]);
      setShowCreate(false);
      await load();
      toast.success("Draft ajuan berhasil dibuat");
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Gagal membuat ajuan");
      toast.error(data.error || "Gagal membuat ajuan");
    }
  }

  async function submitProposal(id: number) {
    const res = await fetch(`/api/proposals/${id}/submit`, { method: "POST" });
    if (res.ok) {
      await load();
      toast.success("Ajuan berhasil dikirim ke WD 2");
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Gagal mengajukan ke WD2");
    }
  }

  function openDecision(id: number, decision: "APPROVED" | "REJECTED") {
    setDeciding({ id, decision });
    setDecisionNote("");
    setDecisionError("");
  }

  async function confirmDecision() {
    if (!deciding) return;
    if (deciding.decision === "REJECTED" && !decisionNote.trim()) {
      setDecisionError("Alasan penolakan wajib diisi");
      return;
    }
    const res = await fetch(`/api/proposals/${deciding.id}/decision`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision: deciding.decision, note: decisionNote }),
    });
    if (res.ok) {
      const wasApproval = deciding.decision === "APPROVED";
      setDeciding(null);
      await load();
      toast.success(wasApproval ? "Ajuan disetujui" : "Ajuan ditolak");
    } else {
      setDecisionError("Gagal menyimpan keputusan");
      toast.error("Gagal menyimpan keputusan");
    }
  }

  async function removeDraft(id: number) {
    if (confirmingRemove !== id) {
      setConfirmingRemove(id);
      return;
    }
    setConfirmingRemove(null);
    const res = await fetch(`/api/proposals/${id}`, { method: "DELETE" });
    if (res.ok) {
      await load();
      toast.success("Draft ajuan berhasil dihapus");
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Gagal menghapus draft ajuan");
    }
  }

  if (loading) return <div>Memuat…</div>;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-medium">Daftar Ajuan</h2>
          {role === "admin" && (
            <Button onClick={() => setShowCreate(true)}>
              <Plus size={16} /> Buat Ajuan Baru
            </Button>
          )}
        </div>
        {proposals.length === 0 ? (
          <div className="text-sm text-muted-foreground">Belum ada ajuan.</div>
        ) : (
          <div className="rounded-lg border bg-card divide-y">
            {proposals.map((p) => (
              <div key={p.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">{p.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {p.number} · {p.division}
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full ${statusColor[p.status]}`}>
                    {statusLabel[p.status]}
                  </span>
                </div>
                {p.note && <p className="text-sm text-muted-foreground">{p.note}</p>}
                <div className="text-sm">
                  Total biaya: <span className="font-medium">Rp {nf.format(p.totalCost)}</span>
                </div>
                {p.decisionNote && (
                  <div className="text-sm text-muted-foreground italic">
                    Catatan WD2: {p.decisionNote}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href={`/proposals/${p.id}/print`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 h-8 rounded-md px-3 text-sm border bg-background hover:bg-accent"
                  >
                    <Printer size={14} /> Cetak Surat
                  </Link>

                  {role === "admin" && p.status === "DRAFT" && (
                    <>
                      <Button size="sm" onClick={() => submitProposal(p.id)}>
                        Ajukan ke WD 2
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => removeDraft(p.id)}>
                        {confirmingRemove === p.id ? "Yakin?" : "Hapus"}
                      </Button>
                      {confirmingRemove === p.id && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setConfirmingRemove(null)}
                        >
                          Batal
                        </Button>
                      )}
                    </>
                  )}

                  {role === "wd2" && p.status === "SUBMITTED" && (
                    <>
                      <Button size="sm" onClick={() => openDecision(p.id, "APPROVED")}>
                        Setujui
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => openDecision(p.id, "REJECTED")}
                      >
                        Tolak
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {role === "admin" && (
        <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Buat Ajuan Baru">
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                placeholder="Judul ajuan (mis. Upgrade PC Ruang Server)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Input
                placeholder="Catatan / alasan (opsional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="text-sm text-muted-foreground">
                Pilih tiket maintenance/upgrade yang belum masuk ajuan lain:
              </div>
              {openTickets.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  Tidak ada tiket terbuka. Buat tiket dulu di halaman Maintenance.
                </div>
              ) : (
                <div className="rounded-md border divide-y max-h-64 overflow-y-auto">
                  {openTickets.map((t) => (
                    <label
                      key={t.id}
                      className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-muted"
                    >
                      <input
                        type="checkbox"
                        checked={selected.includes(t.id)}
                        onChange={() => toggleTicket(t.id)}
                      />
                      <span className="flex-1">
                        #{t.id} · {t.type} · {t.title}
                      </span>
                      <span className="text-muted-foreground">Rp {nf.format(t.cost || 0)}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <div className="text-sm">
                Total biaya terpilih: <span className="font-medium">Rp {nf.format(selectedCost)}</span>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setShowCreate(false)}>
                  Batal
                </Button>
                <Button onClick={createProposal}>Buat Draft Ajuan</Button>
              </div>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        </Modal>
      )}

      {deciding && (
        <Modal
          open={!!deciding}
          onClose={() => setDeciding(null)}
          title={deciding.decision === "APPROVED" ? "Setujui Ajuan" : "Tolak Ajuan"}
          maxWidth="max-w-md"
        >
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm text-muted-foreground">
                {deciding.decision === "APPROVED"
                  ? "Catatan persetujuan (opsional)"
                  : "Alasan penolakan *"}
              </label>
              <Input
                autoFocus
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
              />
            </div>
            {decisionError && <p className="text-sm text-destructive">{decisionError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setDeciding(null)}>
                Batal
              </Button>
              <Button
                variant={deciding.decision === "REJECTED" ? "destructive" : "default"}
                onClick={confirmDecision}
              >
                {deciding.decision === "APPROVED" ? "Setujui" : "Tolak"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
