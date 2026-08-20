import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-server";
import { CatalogClient } from "@/components/catalog-client";

export default async function CatalogPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Katalog Inventaris</h1>
        <p className="text-sm text-muted-foreground">
          {user.role === "wd2"
            ? "Tinjauan visual inventaris seluruh divisi."
            : `Tinjauan visual inventaris Divisi ${user.division}.`}
        </p>
      </div>
      <CatalogClient />
    </div>
  );
}
