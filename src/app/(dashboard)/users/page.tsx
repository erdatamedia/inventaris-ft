import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-server";
import { UsersClient } from "@/components/users-client";

export default async function UsersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "wd2") redirect("/dashboard");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Manajemen Pengguna</h1>
        <p className="text-sm text-muted-foreground">
          Kelola akun admin divisi. Buat akun baru saat ada divisi/prodi yang mulai memakai sistem ini.
        </p>
      </div>
      <UsersClient />
    </div>
  );
}
