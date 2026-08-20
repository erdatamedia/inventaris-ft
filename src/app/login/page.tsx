import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Building2 } from "lucide-react";
import { getCurrentUser } from "@/lib/auth-server";
import { LoginForm } from "@/components/login-form";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-4 bg-secondary/30">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building2 size={20} />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">Sistem Inventaris FT</h1>
            <p className="text-sm text-muted-foreground">
              Masuk dengan akun staf untuk mengelola inventaris divisi.
            </p>
          </div>
        </div>
        <LoginForm />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft size={14} /> Kembali ke katalog publik
        </Link>
      </div>
    </div>
  );
}
