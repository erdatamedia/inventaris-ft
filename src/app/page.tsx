import Link from "next/link";
import { LogIn } from "lucide-react";
import { PublicCatalogClient } from "@/components/public-catalog-client";
import { PageTransition } from "@/components/page-transition";

export const metadata = {
  title: "Katalog Inventaris — Fakultas Teknik",
  description:
    "Katalog inventaris Fakultas Teknik Universitas Islam Malang — cari dan lihat informasi barang milik fakultas.",
};

export default function Home() {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      <div className="bg-sidebar text-sidebar-foreground">
        <header>
          <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
            <span className="text-sm font-medium tracking-tight">Fakultas Teknik · Unisma</span>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm text-sidebar-foreground/70 hover:text-sidebar-foreground transition-colors"
            >
              <LogIn size={14} /> Staf
            </Link>
          </div>
        </header>

        <section className="max-w-5xl mx-auto px-4 pt-6 pb-14 sm:pt-10 sm:pb-20">
          <h1 className="text-3xl sm:text-4xl font-light tracking-tight text-balance max-w-2xl">
            Katalog Inventaris Fakultas Teknik
          </h1>
          <p className="mt-3 text-sidebar-foreground/70 max-w-xl text-sm sm:text-base">
            Daftar barang milik Fakultas Teknik yang tercatat pada sistem inventaris —
            terbuka untuk diperiksa oleh siapa saja, termasuk lewat kode QR yang tertempel
            pada barang.
          </p>
        </section>
      </div>

      <main className="flex-1">
        <div className="max-w-5xl mx-auto px-4 py-8">
          <PageTransition>
            <PublicCatalogClient />
          </PageTransition>
        </div>
      </main>

      <footer className="border-t">
        <div className="max-w-5xl mx-auto px-4 py-6 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <span>© {new Date().getFullYear()} Fakultas Teknik, Universitas Islam Malang</span>
          <Link href="/login" className="hover:text-foreground transition-colors">
            Masuk sebagai staf
          </Link>
        </div>
      </footer>
    </div>
  );
}
