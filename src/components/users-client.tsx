"use client";

import { useCallback, useEffect, useState } from "react";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Plus, KeyRound } from "lucide-react";

type User = {
  id: number;
  username: string;
  name: string;
  role: "admin" | "wd2";
  division: string | null;
  createdAt?: string;
};

export function UsersClient() {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<User[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState("");
  const [resetting, setResetting] = useState<User | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const headers = ["Username", "Nama", "Peran", "Divisi", "Aksi"];

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/users", { cache: "no-store" });
    const data = await res.json();
    setUsers(data.items ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onCreate(form: FormData) {
    setCreateError("");
    const payload = {
      username: String(form.get("username") || "").trim(),
      password: String(form.get("password") || ""),
      name: String(form.get("name") || "").trim(),
      division: String(form.get("division") || "").trim(),
    };
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      (document.getElementById("user-form") as HTMLFormElement)?.reset();
      setShowCreate(false);
      setSuccessMsg(`Akun admin ${payload.username} berhasil dibuat.`);
      await load();
    } else {
      const data = await res.json().catch(() => ({}));
      setCreateError(data.error || "Gagal membuat akun");
    }
  }

  async function onReset() {
    if (!resetting) return;
    setResetError("");
    if (resetPassword.length < 6) {
      setResetError("Password minimal 6 karakter");
      return;
    }
    const res = await fetch(`/api/users/${resetting.id}/reset-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ newPassword: resetPassword }),
    });
    if (res.ok) {
      setSuccessMsg(`Password untuk ${resetting.username} berhasil direset.`);
      setResetting(null);
      setResetPassword("");
    } else {
      setResetError("Gagal mereset password");
    }
  }

  const rows = users.map((u) => [
    u.username,
    u.name,
    u.role === "wd2" ? "WD 2" : "Admin",
    u.division || "-",
    u.role === "admin" ? (
      <Button
        key={u.id}
        size="sm"
        variant="secondary"
        onClick={() => {
          setResetting(u);
          setResetPassword("");
          setResetError("");
        }}
      >
        <KeyRound size={14} /> Reset Password
      </Button>
    ) : (
      ""
    ),
  ]);

  return (
    <div className="space-y-4">
      {successMsg && (
        <div className="text-sm rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-3 py-2">
          {successMsg}
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={() => setShowCreate(true)}>
          <Plus size={16} /> Tambah Admin Divisi
        </Button>
      </div>

      {loading ? (
        <div>Memuat…</div>
      ) : (
        <DataTable headers={headers} rows={rows} limit={50} />
      )}

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Tambah Admin Divisi">
        <form
          id="user-form"
          className="grid grid-cols-1 md:grid-cols-2 gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            onCreate(new FormData(e.currentTarget));
          }}
        >
          <Input name="username" placeholder="Username *" required />
          <Input name="password" type="password" placeholder="Password *" required minLength={6} />
          <Input name="name" placeholder="Nama Lengkap *" required className="md:col-span-2" />
          <Input name="division" placeholder="Divisi *" required className="md:col-span-2" />
          {createError && <p className="md:col-span-2 text-sm text-destructive">{createError}</p>}
          <div className="md:col-span-2 flex justify-end gap-2 mt-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>
              Batal
            </Button>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Modal>

      {resetting && (
        <Modal open={!!resetting} onClose={() => setResetting(null)} title={`Reset Password — ${resetting.username}`} maxWidth="max-w-md">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm text-muted-foreground">Password Baru</label>
              <Input
                type="password"
                autoFocus
                minLength={6}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
              />
            </div>
            {resetError && <p className="text-sm text-destructive">{resetError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setResetting(null)}>
                Batal
              </Button>
              <Button onClick={onReset}>Reset Password</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
